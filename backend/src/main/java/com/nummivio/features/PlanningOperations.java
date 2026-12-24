package com.nummivio.features;
import java.util.*;import java.security.Principal;
interface PlanningOperations {
 Object budgets(UUID owner,String month);
 Object budget(UUID owner,Map<String,Object> b);
 Object budget(UUID owner,UUID k,Map<String,Object>b);
 void db(UUID owner,UUID k);
 Object goals(UUID owner);
 Object create(UUID owner,Map<String,Object>b);
 Object update(UUID owner,UUID k,Map<String,Object>b);
 void dg(UUID owner,UUID k);
 Object contributions(UUID owner,UUID k);
 Object add(UUID owner,UUID k,Map<String,Object>b);
 void dc(UUID owner,UUID k,UUID c);
}
