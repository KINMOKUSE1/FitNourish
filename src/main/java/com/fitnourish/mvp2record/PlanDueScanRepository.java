package com.fitnourish.mvp2record;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDate;
import java.util.Optional;

public interface PlanDueScanRepository extends JpaRepository<PlanDueScan, String> {
    Optional<PlanDueScan> findByPlanIdAndScanDate(String planId, LocalDate scanDate);
}
