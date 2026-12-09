package com.fitnourish.profile;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface StudentProfileRepository extends JpaRepository<StudentProfile, String> {
    Optional<StudentProfile> findByStudentId(String studentId);
    boolean existsByStudentId(String studentId);
}
