package com.hyland.metadatadashboardbuilder.controller;

import com.hyland.metadatadashboardbuilder.dto.common.ApiResponse;
import com.hyland.metadatadashboardbuilder.dto.request.QueryRequest;
import com.hyland.metadatadashboardbuilder.querybuilder.LogicalQuery;
import com.hyland.metadatadashboardbuilder.querybuilder.QueryBuilderService;
import com.hyland.metadatadashboardbuilder.sqlbuilder.SqlBuilderService;
import com.hyland.metadatadashboardbuilder.sqlbuilder.SqlGenerationResult;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;

@RestController
@RequestMapping("/api/queries")
@RequiredArgsConstructor
public class QueryController {

    private final QueryBuilderService queryBuilderService;
    private final SqlBuilderService sqlBuilderService;

    @PostMapping("/sql")
    public ResponseEntity<ApiResponse<SqlGenerationResult>> generateSql(@RequestBody QueryRequest request) {
        try {
            LogicalQuery logicalQuery = queryBuilderService.buildLogicalQuery(request);
            SqlGenerationResult result = sqlBuilderService.buildSql(logicalQuery);

            return ResponseEntity.ok(ApiResponse.<SqlGenerationResult>builder()
                    .success(true)
                    .message("SQL generated successfully")
                    .data(result)
                    .timestamp(LocalDateTime.now())
                    .build());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(ApiResponse.<SqlGenerationResult>builder()
                    .success(false)
                    .message(ex.getMessage())
                    .data(null)
                    .timestamp(LocalDateTime.now())
                    .build());
        }
    }
}