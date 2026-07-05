package com.hyland.metadatadashboardbuilder.repository;

import com.hyland.metadatadashboardbuilder.entity.WidgetConfiguration;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface WidgetConfigurationRepository extends JpaRepository<WidgetConfiguration, Long> {

    Optional<WidgetConfiguration> findByWidgetId(Long widgetId);
}
