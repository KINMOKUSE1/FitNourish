package com.fitnourish.feedback;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface QuestionRepository extends JpaRepository<Question, String> {
    List<Question> findByRecordIdOrderByCreatedAtAsc(String recordId);
    List<Question> findByStudentIdOrderByCreatedAtAsc(String studentId);
}
