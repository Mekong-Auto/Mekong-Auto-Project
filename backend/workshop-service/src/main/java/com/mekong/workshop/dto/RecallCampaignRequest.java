package com.mekong.workshop.dto;

import java.util.List;

public record RecallCampaignRequest(String campaignCode, String title, String description,
                                    String defaultTaskName, String status, String remedyType,
                                    List<String> vins) {}
