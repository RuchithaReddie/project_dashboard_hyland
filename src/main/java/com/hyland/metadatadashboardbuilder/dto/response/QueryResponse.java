package com.hyland.metadatadashboardbuilder.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;
import java.util.Map;

/**
 * Response payload returned after executing a query against dataset data.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QueryResponse {

    private List<String> columns;
    private List<Map<String, Object>> rows;
    private Long executionTime;
}
