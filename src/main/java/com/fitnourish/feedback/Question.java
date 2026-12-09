package com.fitnourish.feedback;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "questions")
public class Question {
    @Id
    public String id;
    public String recordId;
    public String studentId;
    public String content;
    public LocalDateTime createdAt = LocalDateTime.now();

    public Question() {}
}
