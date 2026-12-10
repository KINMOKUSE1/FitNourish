package com.fitnourish.feedback;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "feedback")
public class Feedback {
    @Id
    public String id;
    public String questionId;
    public String coachId;
    public String content;
    public LocalDateTime createdAt = LocalDateTime.now();

    public Feedback() {}
}
