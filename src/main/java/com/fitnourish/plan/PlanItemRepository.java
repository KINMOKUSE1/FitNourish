package com.fitnourish.plan;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PlanItemRepository extends JpaRepository<TrainingPlanItem, String> {
    List<TrainingPlanItem> findByPlanIdOrderBySortOrderAsc(String planId);
    void deleteByPlanId(String planId);
    long countByPlanId(String planId);
}
