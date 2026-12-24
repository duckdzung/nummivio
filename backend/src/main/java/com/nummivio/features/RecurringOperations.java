package com.nummivio.features;
import com.nummivio.domain.Entry;import java.time.LocalDate;import java.util.*;
interface RecurringOperations {
 record Rule(UUID id,Entry transaction,Recurrence.Frequency frequency,LocalDate nextDate,boolean active){}
 List<Rule> list(UUID owner); Rule create(UUID owner,Map<String,Object> b); Rule update(UUID owner,UUID id,Map<String,Object>b); void delete(UUID owner,UUID id); Entry decode(String s);
}
