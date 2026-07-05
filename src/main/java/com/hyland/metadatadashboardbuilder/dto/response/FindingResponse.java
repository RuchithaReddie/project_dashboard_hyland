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
public class FindingResponse {

    private Long id;
    private String severity;
    private String wcagSuccessCriterion;
    private String ruleId;
    private String pageUrl;
    private String selector;
    private String description;
    private String impact;
    private Boolean requiresHumanReview;
    private String tags;
}