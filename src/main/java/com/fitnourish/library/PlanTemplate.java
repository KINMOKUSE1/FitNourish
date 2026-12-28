package com.fitnourish.library;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "plan_templates")
public class PlanTemplate {
    @Id
    public String id;
    public String coachId;
    public String type;
    public String title;
    @Lob
    public String bodyJson;
    public String status = "ACTIVE";
    public LocalDateTime createdAt = LocalDateTime.now();

    public PlanTemplate() {}
}
