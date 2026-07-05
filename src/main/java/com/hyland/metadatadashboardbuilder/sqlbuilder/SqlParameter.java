package com.hyland.metadatadashboardbuilder.sqlbuilder;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Represents a prepared statement parameter bound to a generated SQL statement.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SqlParameter {

    private int index;
    private String name;
    private Object value;
}
