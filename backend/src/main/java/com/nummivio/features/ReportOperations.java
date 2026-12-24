package com.nummivio.features;
import java.time.LocalDate;import java.util.*;
interface ReportOperations {Map<String,Object> summary(UUID user,LocalDate from,LocalDate to);}
