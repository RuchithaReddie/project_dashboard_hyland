package com.hyland.metadatadashboardbuilder.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditSectionItemResponse {

    private Long id;
    private String sectionType;
    private String itemId;
    private String metricName;
    private String metricValue;
    private String metricUnit;
    private String ruleId;
    private String status;
    private String pageUrl;
    private String selector;
    private String description;
    private String evidence;
    private String impact;
    private String tags;
}