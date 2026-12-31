package com.nummivio;
import com.nummivio.domain.*;
import static org.assertj.core.api.Assertions.*;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.Test;

class BudgetTimelineTest {
 static LocalDate month(int m){return LocalDate.of(2027,m,1);}
 static BudgetTimeline.Term term(int m,boolean once,boolean active,long limit,UUID category){
  return new BudgetTimeline.Term(UUID.randomUUID(),month(m),once,active,limit,
      new BudgetIdentity("Family","family"),new BudgetScope(List.of(category)));
 }
 @Test void effectiveDatesAndExceptionsDoNotMaterializeMonths(){
  UUID c=UUID.randomUUID();
  var timeline=new BudgetTimeline(List.of(term(1,false,true,100,c),term(2,true,true,150,c),term(3,false,true,200,c),term(5,true,false,200,c)));
  assertThat(timeline.effective(LocalDate.of(2026,12,1))).isEmpty();
  assertThat(timeline.effective(month(1)).orElseThrow().limit()).isEqualTo(100);
  assertThat(timeline.effective(month(2)).orElseThrow().limit()).isEqualTo(150);
  assertThat(timeline.effective(month(3)).orElseThrow().limit()).isEqualTo(200);
  assertThat(timeline.effective(month(5)).orElseThrow().active()).isFalse();
  assertThat(timeline.effective(LocalDate.of(2050,1,1)).orElseThrow().limit()).isEqualTo(200);
  assertThat(timeline.allocations()).hasSize(4);
 }
 @Test void legacyOneMonthBudgetsAreExceptionsWithoutABaseTerm(){
  UUID c=UUID.randomUUID();
  var timeline=new BudgetTimeline(List.of(term(9,true,true,500,c)));
  assertThat(timeline.effective(month(8))).isEmpty();
  assertThat(timeline.effective(month(9)).orElseThrow().limit()).isEqualTo(500);
  assertThat(timeline.effective(month(10))).isEmpty();
  assertThat(timeline.allocations()).hasSize(1);
  assertThatThrownBy(()->new BudgetTimeline(List.of())).isInstanceOf(IllegalArgumentException.class);
 }
 @Test void detectsConflictWithFutureOrOverridePeriodButAllowsAdjacent(){
  UUID c=UUID.randomUUID();
  var a=new BudgetTimeline(List.of(term(1,false,true,100,c),term(3,false,false,100,c)));
  var b=new BudgetTimeline(List.of(term(3,false,true,200,c)));
  var allocations=new ArrayList<>(a.allocations());allocations.addAll(b.allocations());
  assertThatCode(()->BudgetTimeline.validateNoConflicts(allocations)).doesNotThrowAnyException();
  allocations.add(new BudgetTimeline.Allocation(c,month(5),month(6)));
  assertThatThrownBy(()->BudgetTimeline.validateNoConflicts(allocations)).isInstanceOf(IllegalArgumentException.class);
  var exception=new BudgetTimeline(List.of(term(1,false,true,100,c),term(2,true,false,100,c)));
  var gap=new ArrayList<>(exception.allocations());gap.add(new BudgetTimeline.Allocation(c,month(2),month(3)));
  assertThatCode(()->BudgetTimeline.validateNoConflicts(gap)).doesNotThrowAnyException();
 }
}
