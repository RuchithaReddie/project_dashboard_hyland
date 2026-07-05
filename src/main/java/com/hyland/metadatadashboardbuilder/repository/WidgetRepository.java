package com.hyland.metadatadashboardbuilder.repository;

import com.hyland.metadatadashboardbuilder.entity.Widget;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface WidgetRepository extends JpaRepository<Widget, Long> {

    List<Widget> findByDashboardId(Long dashboardId);
}
