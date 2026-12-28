package com.fitnourish.photo;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProgressPhotoRepository extends JpaRepository<ProgressPhoto, String> {
    List<ProgressPhoto> findByStudentIdOrderByRecordDateAscCreatedAtAsc(String studentId);
}
