package com.mekong.sales.exception;
import java.util.Map;
public class RegistrationExpenseException extends RuntimeException {private final int status;private final String code;private final Map<String,String> details;public RegistrationExpenseException(int s,String c){this(s,c,Map.of());}public RegistrationExpenseException(int s,String c,Map<String,String>d){super("Registration expense request could not be completed");status=s;code=c;details=Map.copyOf(d);}public int getStatus(){return status;}public String getCode(){return code;}public Map<String,String> getDetails(){return details;}}
