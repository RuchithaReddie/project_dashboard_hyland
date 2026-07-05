package com.hyland.metadatadashboardbuilder.metadataengine;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Summary data returned after metadata persistence completes.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MetadataSummary {

    private int totalFields;
    private int primitiveFields;
    private int objects;
    private int arrays;
    private int maxDepth;
}
