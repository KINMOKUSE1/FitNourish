package com.fitnourish.record;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RecordRepository extends JpaRepository<ExecutionRecord, String> {
    List<ExecutionRecord> findByStudentIdOrderByCreatedAtDesc(String studentId);
    List<ExecutionRecord> findByStudentIdAndTypeOrderByRecordDateAscCreatedAtAsc(String studentId, String type);
    List<ExecutionRecord> findByPlanIdAndStudentIdOrderByCreatedAtAsc(String planId, String studentId);
}
