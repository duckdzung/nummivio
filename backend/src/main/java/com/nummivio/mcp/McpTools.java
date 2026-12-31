package com.nummivio.mcp;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.nummivio.infrastructure.RateLimits;
import com.nummivio.infrastructure.UserThrottleFilter;
import io.modelcontextprotocol.common.McpTransportContext;
import io.modelcontextprotocol.modern.server.McpSyncResponse;
import io.modelcontextprotocol.modern.server.feature.McpSyncTool;
import io.modelcontextprotocol.modern.server.feature.McpSyncToolRepository;
import io.modelcontextprotocol.modern.server.feature.ToolsFeature;
import io.modelcontextprotocol.modern.server.feature.ToolsPage;
import io.modelcontextprotocol.server.McpServer;
import io.modelcontextprotocol.spec.McpSchema;
import jakarta.validation.Validator;
import java.io.IOException;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Parameter;
import java.security.Principal;
import java.time.DateTimeException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.LoggerFactory;
import org.springframework.ai.mcp.server.webmvc.transport.WebMvcModernServerTransport;
import org.springframework.ai.mcp.server.webmvc.transport.WebMvcStatelessServerTransport;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.ConversionService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.util.ReflectionUtils;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.function.RouterFunction;
import org.springframework.web.servlet.function.RouterFunctions;
import org.springframework.web.servlet.function.ServerRequest;
import org.springframework.web.servlet.function.ServerResponse;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "app.mcp.enabled", havingValue = "true")
class McpTools {
  private static final int MAX_PAYLOAD = 256 * 1024;
  private static final String SUBJECT = "nummivio.subject";

  record Subject(String owner, boolean canWrite) {}
  record Bound(McpOperations.Operation operation, HandlerMethod handler, Map<String, Object> input) {}
  record Result(String text, boolean error) {}

  @Bean
  RouterFunction<ServerResponse> mcpRoutes(
      @Qualifier("requestMappingHandlerMapping") RequestMappingHandlerMapping mappings,
      @Qualifier("mvcConversionService") ConversionService conversion, ObjectMapper json, Validator validator,
      RateLimits limits, McpSecurity.Site site) {
    var legacyTransport = WebMvcStatelessServerTransport.builder()
        .messageEndpoint(McpSecurity.ENDPOINT).maxRequestSize(MAX_PAYLOAD).contextExtractor(McpTools::context).build();
    var legacy = McpServer.sync(legacyTransport).serverInfo("Nummivio", "1.0.0").validateToolInputs(true)
        .addToolFilter((context, tool) -> Boolean.TRUE.equals(tool.annotations().readOnlyHint()) || subject(context).canWrite());
    var tools = new LinkedHashMap<String, McpSyncTool>();
    for (var operation : McpOperations.TOOLS) {
      var binding = bind(mappings, operation);
      var tool = McpSchema.Tool.builder().name(operation.name()).description(operation.description())
          .inputSchema(binding.input()).annotations(new McpSchema.ToolAnnotations(null, operation.readOnly(),
              operation.destructive(), operation.readOnly() || operation.name().equals("create_transaction"), false, null))
          .build();
      legacy.toolCall(tool, (context, request) -> {
        var result = invoke(binding, subject(context), request.arguments(), conversion, json, validator, limits, site);
        return McpSchema.CallToolResult.builder().addTextContent(result.text()).isError(result.error()).build();
      });
      var modernTool = io.modelcontextprotocol.modern.McpSchema.Tool.builder(tool.name(), binding.input())
          .description(tool.description()).annotations(new io.modelcontextprotocol.modern.McpSchema.ToolAnnotations(
              null, operation.readOnly(), operation.destructive(), tool.annotations().idempotentHint(), false)).build();
      tools.put(tool.name(), McpSyncTool.of(modernTool, (context, request) -> {
        var result = invoke(binding, subject(context.transportContext()), request.arguments(), conversion, json, validator, limits, site);
        return McpSyncResponse.result(new io.modelcontextprotocol.modern.McpSchema.CallToolResult(
            List.of(io.modelcontextprotocol.modern.McpSchema.TextContent.builder(result.text()).build()),
            null, result.error(), null, null));
      }));
    }
    legacy.build();

    var modern = io.modelcontextprotocol.modern.server.McpServer.builder()
        .serverInfo(io.modelcontextprotocol.modern.McpSchema.Implementation.builder("Nummivio", "1.0.0").build())
        .feature(ToolsFeature.ofSync(new McpSyncToolRepository() {
          @Override
          public ToolsPage list(io.modelcontextprotocol.modern.server.McpRequestContext context, String cursor) {
            var subject = subject(context.transportContext());
            return ToolsPage.of(tools.values().stream().map(McpSyncTool::definition)
                .filter(tool -> Boolean.TRUE.equals(tool.annotations().readOnlyHint()) || subject.canWrite()).toList());
          }

          @Override
          public McpSyncTool find(io.modelcontextprotocol.modern.server.McpRequestContext context, String name) {
            return tools.get(name);
          }
        })).build();
    var modernTransport = WebMvcModernServerTransport.builder(modern)
        .messageEndpoint(McpSecurity.ENDPOINT).maxRequestSize(MAX_PAYLOAD).contextExtractor(McpTools::context).build();
    return RouterFunctions.nest(request -> "2026-07-28".equals(request.headers().firstHeader("MCP-Protocol-Version"))
            || "server/discover".equals(request.headers().firstHeader("Mcp-Method")), modernTransport.getRouterFunction())
        .and(legacyTransport.getRouterFunction());
  }

  private static McpTransportContext context(ServerRequest request) {
    var principal = (Authentication) request.principal().orElseThrow();
    boolean canWrite = principal.getAuthorities().stream()
        .anyMatch(authority -> ("SCOPE_" + McpClients.WRITE).equals(authority.getAuthority()));
    return McpTransportContext.create(Map.of(SUBJECT, new Subject(principal.getName(), canWrite)));
  }

  private static Subject subject(McpTransportContext context) {
    return (Subject) context.get(SUBJECT);
  }

  private static Bound bind(RequestMappingHandlerMapping mappings, McpOperations.Operation operation) {
    var candidates = mappings.getHandlerMethods().entrySet().stream()
        .filter(entry -> entry.getKey().getPatternValues().contains(operation.path())
            && entry.getKey().getMethodsCondition().getMethods().contains(RequestMethod.valueOf(operation.method())))
        .map(Map.Entry::getValue).toList();
    if (candidates.size() != 1) throw new IllegalStateException("No unique REST handler for " + operation.name());
    var handler = candidates.getFirst().createWithResolvedBean();
    var fields = new LinkedHashMap<String, Object>();
    var required = new ArrayList<String>();
    for (Parameter parameter : handler.getMethod().getParameters()) {
      if (parameter.getType() == Principal.class) continue;
      if (parameter.isAnnotationPresent(RequestBody.class)) {
        if (operation.appAction() != null) continue;
        if (operation.body() == null) throw new IllegalStateException("Missing MCP body schema: " + operation.name());
        fields.put("body", operation.body());
        required.add("body");
      } else {
        var path = parameter.getAnnotation(PathVariable.class);
        var query = parameter.getAnnotation(RequestParam.class);
        if (path == null && query == null) throw new IllegalStateException("Unsupported MCP parameter: " + parameter);
        var key = argumentName(parameter);
        fields.put(key, McpOperations.argumentType(parameter.getType(), key));
        if (path != null || query.required()) required.add(key);
      }
    }
    ReflectionUtils.makeAccessible(handler.getMethod());
    return new Bound(operation, handler,
        Map.of("type", "object", "properties", fields, "required", required, "additionalProperties", false));
  }

  private static String argumentName(Parameter parameter) {
    var name = parameter.getName();
    if (name.equals("c")) return "contributionId";
    if (!name.equals("k")) return name;
    return parameter.getDeclaringExecutable().getName().matches("budget|db") ? "budgetId" : "goalId";
  }

  private static Result invoke(Bound binding, Subject subject, Map<String, Object> arguments,
      ConversionService conversion, ObjectMapper json, Validator validator, RateLimits limits, McpSecurity.Site site) {
    var operation = binding.operation();
    if (!operation.readOnly() && !subject.canWrite())
      return error("INSUFFICIENT_SCOPE: Reconnect and allow changes before calling this tool.");
    if (operation.appAction() != null)
      return new Result(operation.appAction() + " " + site.origin() + "/", false);
    try {
      limits.require(UserThrottleFilter.rule(operation.method(), operation.path()), subject.owner());
      var method = binding.handler().getMethod();
      var parameters = method.getParameters();
      var values = new Object[parameters.length];
      var input = arguments == null ? Map.of() : arguments;
      for (int i = 0; i < parameters.length; ++i) {
        var parameter = parameters[i];
        if (parameter.getType() == Principal.class) {
          values[i] = (Principal) subject::owner;
        } else if (parameter.isAnnotationPresent(RequestBody.class)) {
          var type = json.constructType(parameter.getParameterizedType());
          var body = json.convertValue(input.get("body"), type);
          if (body == null || !validator.validate(body).isEmpty()) return error("BAD_REQUEST: Invalid input.");
          values[i] = body;
        } else {
          var value = input.get(argumentName(parameter));
          values[i] = value == null ? null : conversion.convert(value, parameter.getType());
        }
      }
      Object response = method.invoke(binding.handler().getBean(), values);
      if (response instanceof ResponseEntity<?> entity) response = entity.getBody();
      var bytes = json.writeValueAsBytes(response == null ? Map.of("ok", true) : response);
      return bytes.length > MAX_PAYLOAD
          ? error("Result is too large. Narrow the date range or other filters.")
          : new Result(new String(bytes, java.nio.charset.StandardCharsets.UTF_8), false);
    } catch (InvocationTargetException e) {
      return failure(operation, e.getCause());
    } catch (ReflectiveOperationException | IllegalArgumentException | DateTimeException | IOException
             | RateLimits.Exceeded | org.springframework.core.convert.ConversionException e) {
      return failure(operation, e);
    }
  }

  private static Result failure(McpOperations.Operation operation, Throwable cause) {
    return switch (cause) {
      case IllegalArgumentException ignored -> error("BAD_REQUEST: Invalid input.");
      case DateTimeException ignored -> error("BAD_REQUEST: Invalid date.");
      case org.springframework.core.convert.ConversionException ignored -> error("BAD_REQUEST: Invalid input.");
      case EmptyResultDataAccessException ignored -> error("NOT_FOUND: Record not found.");
      case DataIntegrityViolationException ignored -> error("CONFLICT: Conflicting or invalid record.");
      case RateLimits.Exceeded limited -> error("TOO_MANY_REQUESTS: Retry after " + limited.retryAfter + " seconds.");
      case ResponseStatusException status when status.getStatusCode().is4xxClientError() ->
          error(status.getStatusCode().value() + ": " + status.getReason());
      default -> {
        LoggerFactory.getLogger(McpTools.class).error("MCP tool {} failed ({})", operation.name(), cause.getClass().getSimpleName());
        yield error("The operation could not be completed.");
      }
    };
  }

  private static Result error(String message) {
    return new Result(message, true);
  }
}
