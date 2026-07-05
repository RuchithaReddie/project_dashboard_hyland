package com.hyland.metadatadashboardbuilder.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AuditSectionsResponse {

    private List<AuditSectionItemResponse> costMetrics;
    private List<AuditSectionItemResponse> evidenceDetails;
    private List<AuditSectionItemResponse> passedChecks;
    private List<AuditSectionItemResponse> inapplicableChecks;
}