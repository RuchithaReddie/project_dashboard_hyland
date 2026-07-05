package com.hyland.metadatadashboardbuilder.querybuilder;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Represents a filter clause in a logical query.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LogicalFilter {

    private String field;
    private String operator;
    private Object value;
}
