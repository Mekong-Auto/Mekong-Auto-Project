package com.mekong.finance.repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;

@Repository
public class FinanceLockRepository {

    @PersistenceContext
    private EntityManager entityManager;

    public void acquireAdvisoryLock(String lockKey) {
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey, 0))")
                .setParameter("lockKey", lockKey)
                .getSingleResult();
    }

    public boolean checkDatabaseHealth() {
        Object result = entityManager.createNativeQuery("SELECT 1").getSingleResult();
        return result != null;
    }
}
