package com.hyland.metadatadashboardbuilder.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "dataset_fields")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class DatasetField {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "dataset_id", nullable = false)
    private Dataset dataset;

    @Column(nullable = false)
    private String fieldName;

    @Column(nullable = false)
    private String fieldPath;

    @Column(nullable = false)
    private String dataType;

    @Column(nullable = false)
    private Boolean isNullable;

    @Column(nullable = false)
    private Boolean isArray;

    @Column(nullable = false)
    private Boolean isObject;

    private String parentPath;
}
