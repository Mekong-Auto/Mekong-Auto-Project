package com.mekong.sales.repository;
import com.mekong.sales.entity.*; import jakarta.persistence.LockModeType; import org.springframework.data.jpa.repository.Lock; import java.util.*; import org.springframework.data.jpa.repository.JpaRepository; import org.springframework.data.jpa.repository.JpaSpecificationExecutor; import org.springframework.data.jpa.repository.Query; import org.springframework.data.repository.query.Param;
public interface RegistrationExpenseRepository extends JpaRepository<RegistrationExpense,UUID>,JpaSpecificationExecutor<RegistrationExpense>{
 @org.springframework.data.jpa.repository.Query(value="SELECT coalesce(max(CAST(right(case_code,4) AS integer)),0) FROM public.registration_expenses WHERE case_code ~ :pattern",nativeQuery=true)
 int maxCodeSuffix(@org.springframework.data.repository.query.Param("pattern") String pattern);Optional<RegistrationExpense> findByContractId(UUID contractId); List<RegistrationExpense> findByContractIdOrderByCreatedAtDescIdAsc(UUID contractId); List<RegistrationExpense> findByContractIdInOrderByContractIdAscCreatedAtDescIdDesc(Collection<UUID> contractIds); @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select e from RegistrationExpense e where e.id=:id") Optional<RegistrationExpense> lockById(@Param("id")UUID id);}


