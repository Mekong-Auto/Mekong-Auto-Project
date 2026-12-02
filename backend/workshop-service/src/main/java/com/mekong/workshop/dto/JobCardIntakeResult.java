package com.mekong.workshop.dto;

import com.mekong.workshop.entity.JobCard;

public record JobCardIntakeResult(JobCard jobCard, boolean created) {
}
