package com.hyland.metadatadashboardbuilder.querybuilder;

import com.hyland.metadatadashboardbuilder.dto.request.QueryRequest;

/**
 * Contract for constructing a logical query from a request DTO.
 */
public interface QueryBuilderService {

    /**
     * Builds a logical query from a validated frontend request.
     *
     * @param queryRequest the request to transform
     * @return the logical query object
     */
    LogicalQuery buildLogicalQuery(QueryRequest queryRequest);
}
