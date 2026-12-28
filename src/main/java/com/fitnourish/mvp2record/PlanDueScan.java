package com.fitnourish.mvp2record;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "plan_due_scans", uniqueConstraints = @UniqueConstraint(name = "uq_plan_due_scan", columnNames = {"plan_id", "scan_date"}))
public class PlanDueScan {
    @Id
    public String id;
    @Column(name = "plan_id", nullable = false)
    public String planId;
    @Column(name = "scan_date", nullable = false)
    public LocalDate scanDate;
    public String status = "SCANNED";
    public LocalDateTime createdAt = LocalDateTime.now();

    public PlanDueScan() {}
}
