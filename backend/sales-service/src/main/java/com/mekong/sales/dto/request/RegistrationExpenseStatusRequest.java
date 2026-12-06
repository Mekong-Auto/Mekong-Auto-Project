package com.mekong.sales.dto.request;
import com.fasterxml.jackson.annotation.*; import com.fasterxml.jackson.databind.JsonNode;
public class RegistrationExpenseStatusRequest { private String status; public String getStatus(){return status;} public void setStatus(JsonNode v){if(v==null||!v.isTextual())throw new IllegalArgumentException("Invalid status");status=v.textValue();} @JsonAnySetter public void reject(String n,Object v){throw new IllegalArgumentException("Unsupported status field");}}
