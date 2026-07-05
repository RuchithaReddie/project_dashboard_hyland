package com.hyland.metadatadashboardbuilder.querybuilder;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Represents an aggregation operation in a logical query.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LogicalAggregation {

    private String function;
    private String field;
}
