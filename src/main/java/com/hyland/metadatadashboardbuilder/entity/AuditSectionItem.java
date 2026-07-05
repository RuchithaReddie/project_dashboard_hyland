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
@Table(name = "audit_section_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class AuditSectionItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "dataset_id", nullable = false)
    private Dataset dataset;

    @Column(nullable = false)
    private String sectionType;

    private String itemId;

    private String metricName;

    @Column(length = 10000)
    private String metricValue;

    private String metricUnit;

    private String ruleId;

    private String status;

    @Column(length = 1000)
    private String pageUrl;

    @Column(length = 1000)
    private String selector;

    @Column(length = 2000)
    private String description;

    @Column(length = 2000)
    private String evidence;

    @Column(length = 1000)
    private String impact;

    @Column(length = 1000)
    private String tags;
}