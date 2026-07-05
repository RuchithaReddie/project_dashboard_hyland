package com.hyland.metadatadashboardbuilder.querybuilder;

import com.hyland.metadatadashboardbuilder.entity.Dataset;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/**
 * Internal representation of a validated user query before it reaches any execution layer.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LogicalQuery {

    private Dataset dataset;
    private List<LogicalField> selectedFields;
    private List<LogicalGroupBy> groupByFields;
    private List<LogicalAggregation> aggregations;
    private List<LogicalFilter> filters;
    private List<LogicalSort> sorting;
    private String chartType;
}
