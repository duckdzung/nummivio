package com.nummivio.features;

import com.fasterxml.jackson.databind.*;
import com.nummivio.domain.Entry;
import com.nummivio.domain.CategoryTree;
import com.nummivio.domain.BudgetScope;
import com.nummivio.domain.BudgetIdentity;
import com.nummivio.domain.BudgetTimeline;
import com.nummivio.infrastructure.JdbcCategoryTree;
import com.nummivio.infrastructure.Quotas;
import java.time.*;
import java.util.*;
import java.util.function.Function;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
class Backups {
 private final JdbcTemplate db;
 private final ObjectMapper json;
 Backups(JdbcTemplate db,ObjectMapper json){this.db=db;this.json=json.copy().enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES).disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT);}
 record Wallet(UUID id,String name,String type,Long openingBalance,String icon,Boolean archived){}
 record Category(UUID id,String name,String type,String icon,UUID parentId,Boolean archived){}
 record Tag(UUID id,String name){}
 record Tx(UUID id,String type,Long amount,UUID walletId,UUID toWalletId,UUID categoryId,LocalDate date,String note,UUID clientRequestId,Instant createdAt){}
 record TxTag(UUID transactionId,UUID tagId){}
 record Budget(UUID id,UUID categoryId,List<UUID>categoryIds,LocalDate month,Long limit,String name,String icon){}
 record Plan(UUID id){}
 record PlanTerm(UUID id,UUID planId,LocalDate month,Boolean onlyMonth,Boolean active,Long limit,String name,String icon,List<UUID>categoryIds){}
 record Goal(UUID id,String name,Long targetAmount,LocalDate targetDate,String icon){}
 record Contribution(UUID id,UUID goalId,Long amount,LocalDate date){}
 record Rule(UUID id,Entry template,String frequency,LocalDate nextDate,Boolean active,Integer anchorDay){}
 record Snapshot(Integer version,List<Wallet>wallets,List<Category>categories,List<Tag>tags,List<Tx>transactions,List<TxTag>transactionTags,List<Budget>budgets,List<Plan>budgetPlans,List<PlanTerm>budgetPlanTerms,List<Goal>goals,List<Contribution>contributions,List<Rule>recurring){}
 private <T> List<T> rows(UUID user,String select,Class<T> kind){
  return db.query("select row_to_json(x)::text from ("+select+") x",(r,i)->{
   try{return json.readValue(r.getString(1),kind);}catch(Exception e){throw new IllegalStateException("Unable to export record",e);}
  },user);
 }
 @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
 public Snapshot snapshot(UUID u){
  return new Snapshot(1,
   rows(u,"select id,name,type,opening_balance as \"openingBalance\",icon,archived from wallets where user_id=?",Wallet.class),
   rows(u,"select id,name,type,icon,parent_id as \"parentId\",archived from categories where user_id=?",Category.class),
   rows(u,"select id,name from tags where user_id=?",Tag.class),
   rows(u,"select id,type,amount,wallet_id as \"walletId\",to_wallet_id as \"toWalletId\",category_id as \"categoryId\",date,note,client_request_id as \"clientRequestId\",created_at as \"createdAt\" from transactions where user_id=?",Tx.class),
   rows(u,"select tt.transaction_id as \"transactionId\",tt.tag_id as \"tagId\" from transaction_tags tt join transactions t on tt.transaction_id=t.id join tags g on tt.tag_id=g.id and g.user_id=t.user_id where t.user_id=?",TxTag.class),
   
   rows(u,"select b.id,b.category_id as \"categoryId\",array(select bc.category_id from budget_categories bc where bc.budget_id=b.id order by bc.category_id) as \"categoryIds\",b.month,b.amount as \"limit\",b.name,b.icon from budgets b where user_id=?",Budget.class),
   rows(u,"select id from budget_plans where user_id=?",Plan.class),
   rows(u,"select t.id,t.plan_id as \"planId\",t.month,t.only_month as \"onlyMonth\",t.active,t.amount as \"limit\",t.name,t.icon,array(select c.category_id from budget_plan_categories c where c.term_id=t.id order by c.category_id) as \"categoryIds\" from budget_plan_terms t where t.user_id=?",PlanTerm.class),
   rows(u,"select id,name,target_amount as \"targetAmount\",target_date as \"targetDate\",icon from goals where user_id=?",Goal.class),
   rows(u,"select c.id,c.goal_id as \"goalId\",c.amount,c.date from contributions c join goals g on c.goal_id=g.id where g.user_id=?",Contribution.class),
   rows(u,"select id,template,frequency,next_date as \"nextDate\",active,anchor_day as \"anchorDay\" from recurring where user_id=?",Rule.class));
 }
 private static IllegalArgumentException invalid(){return new IllegalArgumentException("Invalid backup");}
 private static <T> T req(T v){if(v==null)throw invalid();return v;}
 private static String string(String s){if(req(s).isBlank()||s.length()>128)throw invalid();return s;}
 private static String icon(String s){if(s!=null&&s.length()>64)throw invalid();return s;}
 private static long signed(Long v){long n=req(v);if(n< -Entry.MAX||n>Entry.MAX)throw invalid();return n;}
 private static long positive(Long v){long n=signed(v);if(n<=0)throw invalid();return n;}
 private static <T> Map<UUID,UUID> ids(List<T> rows,Function<T,UUID> f){
  var out=new HashMap<UUID,UUID>();for(T row:req(rows))if(out.put(req(f.apply(req(row))),UUID.randomUUID())!=null)throw invalid();return out;
 }
 private static UUID get(Map<UUID,UUID> map,UUID id){return req(map.get(req(id)));}
 private static UUID opt(Map<UUID,UUID> map,UUID id){return id==null?null:get(map,id);}
 private static <T> Map<UUID,T> index(List<T> list,Function<T,UUID> key){Map<UUID,T> m=new HashMap<>();list.forEach(x->m.put(key.apply(x),x));return m;}
 private static Entry remap(Entry e,Map<UUID,UUID>w,Map<UUID,UUID>c,Map<UUID,UUID>t,Map<UUID,Category>categories){
  req(e);if(e.categoryId()!=null&&!getCategory(categories,e.categoryId()).type().equals(e.type()))throw invalid();
  return new Entry(e.type(),e.amount(),get(w,e.walletId()),opt(w,e.toWalletId()),opt(c,e.categoryId()),e.date(),e.note(),e.tagIds().stream().map(id->get(t,id)).toList(),null);
 }
 private static Category getCategory(Map<UUID,Category> cs,UUID id){return req(cs.get(req(id)));}
 @Transactional(isolation=Isolation.SERIALIZABLE)
 public void restore(UUID u,JsonNode tree){
  Snapshot s;
  try{
   // v1 flat backups may omit parentId. Normalize only this optional field, not missing required data.
   if(tree != null && tree.path("categories").isArray()){
    for(var row:tree.get("categories"))
     if(row instanceof com.fasterxml.jackson.databind.node.ObjectNode object && !object.has("parentId"))
      object.putNull("parentId");
   }
   // Version 1 single-category backups omit categoryIds. New snapshots still expose the
   // singleton alias for older clients, and include the full scope for shared limits.
   if(tree != null && tree.path("budgets").isArray()){
    for(var row:tree.get("budgets"))
     if(row instanceof com.fasterxml.jackson.databind.node.ObjectNode object){
      if(!object.has("categoryIds"))object.putNull("categoryIds");
      if(!object.has("categoryId"))object.putNull("categoryId");
      for(String field:List.of("name","icon")){
       if(!object.has(field))object.putNull(field);
       else if(!object.get(field).isNull()&&!object.get(field).isTextual())throw invalid();
      }
     }
   }
   // Older v1 snapshots contain only independently allocated monthly budgets.
   if(tree instanceof com.fasterxml.jackson.databind.node.ObjectNode object){
    if(!object.has("budgetPlans"))object.putArray("budgetPlans");
    if(!object.has("budgetPlanTerms"))object.putArray("budgetPlanTerms");
   }
   s=json.treeToValue(tree,Snapshot.class);
  }catch(Exception e){throw invalid();}
  if(s==null||!Integer.valueOf(1).equals(s.version()))throw invalid();
  var w=ids(s.wallets(),Wallet::id);var c=ids(s.categories(),Category::id);var t=ids(s.tags(),Tag::id);var tx=ids(s.transactions(),Tx::id);
  var b=ids(s.budgets(),Budget::id);var ps=ids(s.budgetPlans(),Plan::id);var pts=ids(s.budgetPlanTerms(),PlanTerm::id);var g=ids(s.goals(),Goal::id);var co=ids(s.contributions(),Contribution::id);var r=ids(s.recurring(),Rule::id);
  req(s.transactionTags());
  Quotas.check(Quotas.Kind.WALLETS,w.size());Quotas.check(Quotas.Kind.CATEGORIES,c.size());Quotas.check(Quotas.Kind.TAGS,t.size());Quotas.check(Quotas.Kind.TRANSACTIONS,tx.size());
  Quotas.check(Quotas.Kind.BUDGETS,b.size());Quotas.check(Quotas.Kind.BUDGET_PLANS,ps.size());Quotas.check(Quotas.Kind.BUDGET_PLAN_TERMS,pts.size());Quotas.check(Quotas.Kind.GOALS,g.size());Quotas.check(Quotas.Kind.CONTRIBUTIONS,co.size());Quotas.check(Quotas.Kind.RECURRING,r.size());
  var cs=index(s.categories(),Category::id);
  var hierarchy=new CategoryTree(s.categories().stream().map(x->new CategoryTree.Node(
      x.id(),req(x.type()),x.parentId(),req(x.archived()))).toList());
  hierarchy.checkSnapshot();
  // Prevalidate every budget scope before replacing any rows. A snapshot may retain a
  // redundant parent/child pair created by explicit later regrouping, or archived members.
  record Allocation(LocalDate month,UUID category){}
  var scopes=new HashMap<UUID,BudgetScope>();
  var allocated=new HashSet<Allocation>();
  var identities=new HashMap<UUID,BudgetIdentity>();
  for(Budget budget:s.budgets()){
   if(req(budget.month()).getDayOfMonth()!=1)throw invalid();
   positive(budget.limit());
   identities.put(budget.id(),new BudgetIdentity(budget.name(),budget.icon()));
   var scope=BudgetScope.of(budget.categoryId(),budget.categoryIds());
   scope.validate(hierarchy,scope.categoryIds());
   for(UUID category:scope.categoryIds())
    if(!allocated.add(new Allocation(budget.month(),category)))throw invalid();
   scopes.put(budget.id(),scope);
  }
  // Validate all plan revisions, exception dates and cross-period category conflicts before replacement.
  var timelines=new HashMap<UUID,List<BudgetTimeline.Term>>();
  for(PlanTerm term:s.budgetPlanTerms()){
   get(ps,term.planId());
   var scope=new BudgetScope(req(term.categoryIds()));scope.validate(hierarchy,scope.categoryIds());
   var definition=new BudgetTimeline.Term(term.id(),req(term.month()),req(term.onlyMonth()),req(term.active()),positive(term.limit()),
       new BudgetIdentity(req(term.name()),req(term.icon())),scope);
   timelines.computeIfAbsent(term.planId(),k->new ArrayList<>()).add(definition);
  }
  var allocations=new ArrayList<BudgetTimeline.Allocation>();
  for(Plan plan:s.budgetPlans()){
   allocations.addAll(new BudgetTimeline(req(timelines.get(plan.id()))).allocations());
  }
  for(var allocation:allocated)allocations.add(new BudgetTimeline.Allocation(allocation.category(),allocation.month(),allocation.month().plusMonths(1)));
  BudgetTimeline.validateNoConflicts(allocations);
  var wallets=index(s.wallets(),Wallet::id);
  // Do not silently pause or remap future postings. Inactive historical rules may keep their group.
  for(Rule rule:s.recurring()){
   boolean active=req(rule.active());Entry e=req(rule.template());
   if(e.categoryId()!=null&&!hierarchy.accepts(e.categoryId(),e.type(),!active))throw invalid();
   if(active && (req(req(wallets.get(e.walletId())).archived()) ||
       e.toWalletId()!=null && req(req(wallets.get(e.toWalletId())).archived())))throw invalid();
  }
  JdbcCategoryTree.lock(db,u,true);
  // Account lock serializes replacement and prevents deletion during restoration.
  if(db.queryForList("select id from users where id=? for update",u).isEmpty())throw invalid();
  for(String table:List.of("recurring","budget_plans","budgets","goals","transactions","tags","categories","wallets"))
   db.update("delete from "+table+" where user_id=?",u);
  for(Wallet x:s.wallets())db.update("insert into wallets(id,user_id,name,type,opening_balance,icon,archived) values(?,?,?,?,?,?,?)",get(w,x.id()),u,string(x.name()),req(x.type()),signed(x.openingBalance()),icon(x.icon()),req(x.archived()));
  for(Category x:s.categories())db.update("insert into categories(id,user_id,name,type,icon,archived) values(?,?,?,?,?,?)",get(c,x.id()),u,string(x.name()),req(x.type()),icon(x.icon()),req(x.archived()));
  for(Category x:s.categories())if(x.parentId()!=null)db.update("update categories set parent_id=? where id=? and user_id=?",get(c,x.parentId()),get(c,x.id()),u);
  for(Tag x:s.tags())db.update("insert into tags(id,user_id,name) values(?,?,?)",get(t,x.id()),u,string(x.name()));
  for(Tx x:s.transactions()){
   Entry e=remap(new Entry(x.type(),x.amount(),x.walletId(),x.toWalletId(),x.categoryId(),x.date(),x.note(),List.of(),null),w,c,t,cs);
   db.update("insert into transactions(id,user_id,type,amount,wallet_id,to_wallet_id,category_id,date,note,client_request_id,created_at) values(?,?,?,?,?,?,?,?,?,?,?)",get(tx,x.id()),u,e.type(),e.amount(),e.walletId(),e.toWalletId(),e.categoryId(),e.date(),e.note(),x.clientRequestId(),OffsetDateTime.ofInstant(req(x.createdAt()),ZoneOffset.UTC));
  }
  for(TxTag x:s.transactionTags())db.update("insert into transaction_tags(transaction_id,tag_id) values(?,?)",get(tx,req(x).transactionId()),get(t,x.tagId()));
  for(Budget x:s.budgets()){
   BudgetScope scope=scopes.get(x.id());UUID budget=get(b,x.id());
   BudgetIdentity identity=identities.get(x.id());
   db.update("insert into budgets(id,user_id,category_id,month,amount,name,icon) values(?,?,?,?,?,?,?)",
       budget,u,opt(c,scope.legacyId()),x.month(),positive(x.limit()),identity.name(),identity.icon());
   for(UUID category:scope.categoryIds())
    db.update("insert into budget_categories(budget_id,user_id,month,category_id) values(?,?,?,?)",
        budget,u,x.month(),get(c,category));
  }
  for(Plan plan:s.budgetPlans())db.update("insert into budget_plans(id,user_id) values(?,?)",get(ps,plan.id()),u);
  for(var plan:timelines.entrySet())for(var term:plan.getValue()){
   UUID termId=get(pts,term.id());
   db.update("insert into budget_plan_terms(id,user_id,plan_id,month,only_month,active,amount,name,icon) values(?,?,?,?,?,?,?,?,?)",
       termId,u,get(ps,plan.getKey()),term.month(),term.onlyMonth(),term.active(),term.limit(),term.identity().name(),term.identity().icon());
   for(UUID category:term.scope().categoryIds())db.update("insert into budget_plan_categories(term_id,user_id,category_id) values(?,?,?)",termId,u,get(c,category));
  }
  for(Goal x:s.goals())db.update("insert into goals(id,user_id,name,target_amount,target_date,icon) values(?,?,?,?,?,?)",get(g,x.id()),u,string(x.name()),positive(x.targetAmount()),req(x.targetDate()),icon(req(x.icon())));
  for(Contribution x:s.contributions())db.update("insert into contributions(id,goal_id,amount,date) values(?,?,?,?)",get(co,x.id()),get(g,x.goalId()),positive(x.amount()),req(x.date()));
  for(Rule x:s.recurring()){
   var e=remap(x.template(),w,c,t,cs);
   String encoded;try{encoded=json.writeValueAsString(e);}catch(Exception ex){throw invalid();}
   db.update("insert into recurring(id,user_id,template,frequency,next_date,active,anchor_day) values(?,?,?::jsonb,?,?,?,?)",get(r,x.id()),u,encoded,Recurrence.Frequency.valueOf(req(x.frequency())).name(),req(x.nextDate()),req(x.active()),req(x.anchorDay()));
  }
 }
}
