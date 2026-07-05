package com.hyland.metadatadashboardbuilder.dto.request;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;
import java.util.Map;

/**
 * Request payload for query execution against a dataset.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QueryRequest {

    private Long datasetId;
    private String chartType;
    private Map<String, String> roles;
    private List<Map<String, Object>> filters;
    private Map<String, Object> aggregations;
    private Map<String, Object> sorting;

    public String getAggregation() {
        if (aggregations == null || aggregations.isEmpty()) {
            return null;
        }
        Object aggregation = aggregations.get("function");
        return aggregation == null ? null : aggregation.toString();
    }
}
