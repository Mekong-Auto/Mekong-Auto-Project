package com.mekong.sales.service;
import com.mekong.sales.client.RegistrationExpenseFinanceClient;
import com.mekong.sales.dto.request.*;
import com.mekong.sales.dto.response.*;
import com.mekong.sales.entity.*;
import com.mekong.sales.exception.*;
import com.mekong.sales.mapper.RegistrationExpenseMapper;
import com.mekong.sales.repository.*;
import com.mekong.sales.security.*;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
@Service public class RegistrationExpenseService {
 private static final BigDecimal MAX_ESTIMATED_TOTAL = new BigDecimal("9999999999999.99");
 private final RegistrationExpenseRepository repo;private final ContractRepository contracts;private final CurrentActorProvider actors;private final RegistrationExpenseMapper mapper;private final EntityManager em;private final RegistrationExpenseFinanceClient financeClient;private final TransactionTemplate writeTx;private final TransactionTemplate readTx;
 public RegistrationExpenseService(RegistrationExpenseRepository r,ContractRepository c,CurrentActorProvider a,RegistrationExpenseMapper m,EntityManager e){this(r,c,a,m,e,null,null);}
 @Autowired public RegistrationExpenseService(RegistrationExpenseRepository r,ContractRepository c,CurrentActorProvider a,RegistrationExpenseMapper m,EntityManager e,RegistrationExpenseFinanceClient fc,PlatformTransactionManager tm){repo=r;contracts=c;actors=a;mapper=m;em=e;financeClient=fc;if(tm!=null){writeTx=new TransactionTemplate(tm);writeTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);readTx=new TransactionTemplate(tm);readTx.setReadOnly(true);}else{writeTx=null;readTx=null;}}
 @Transactional(readOnly=true) public ApiResponse<List<RegistrationExpenseResponse>> list(RegistrationExpenseListRequest req){var a=actors.current();UUID owner=staff(a)?a.userId():null;if(owner!=null&&req.isStaffProvided())throw new AccessDeniedException("staff filter");var page=repo.findAll(RegistrationExpenseSpecifications.filter(req,owner),req.pageable());return new ApiResponse<>(page.map(mapper::response).getContent(),null,new PaginationMeta(page.getNumber()+1,page.getSize(),page.getTotalElements(),page.getTotalPages()));}
 @Transactional(readOnly=true) public RegistrationExpenseResponse get(UUID id){var e=find(id,false);contract(e.getContractId(),false);return mapper.response(e);}
 @Transactional(readOnly=true) public RegistrationExpenseResponse byContract(UUID id){var c=contract(id,false);return repo.findByContractId(id).map(mapper::response).orElseThrow(()->new RegistrationExpenseException(404,"REGISTRATION_EXPENSE_NOT_FOUND"));}
 @Transactional public RegistrationExpenseResponse create(UUID cid,CreateRegistrationExpenseRequest r){var c=contract(cid,true);if(c.getContractStatus()==ContractStatus.CANCELLED)throw new RegistrationExpenseException(422,"REGISTRATION_EXPENSE_LOCKED");if(repo.findByContractId(cid).isPresent())throw new RegistrationExpenseException(409,"REGISTRATION_EXPENSE_ALREADY_EXISTS");var tax=money(r.getTaxFeeEstimated());var plate=money(r.getPlateFeeEstimated());var inspection=money(r.getInspectionFeeEstimated());var service=money(r.getServiceFee());ensureEstimatedTotal(tax,plate,inspection,service);UUID staff=r.getAssignedStaffId();if(staff!=null&&staff(a())&&!staff.equals(a().userId()))throw new AccessDeniedException("assigned staff");var e=new RegistrationExpense(cid,code(),tax,plate,inspection,service,staff,r.getNotes());return save(e);}
 @Transactional public RegistrationExpenseResponse patch(UUID cid,PatchRegistrationExpenseRequest r){var c=contract(cid,true);var e=repo.findByContractId(cid).orElseThrow(()->new RegistrationExpenseException(404,"REGISTRATION_EXPENSE_NOT_FOUND"));if(staff(a())&&!Objects.equals(c.getSalesStaffId(),a().userId()))throw new RegistrationExpenseException(404,"REGISTRATION_EXPENSE_NOT_FOUND");if(e.getStatus()!=RegistrationExpenseStatus.PREPARING&&r.has("taxFeeEstimated")||e.getStatus()!=RegistrationExpenseStatus.PREPARING&&r.has("plateFeeEstimated")||e.getStatus()!=RegistrationExpenseStatus.PREPARING&&r.has("inspectionFeeEstimated")||e.getStatus()!=RegistrationExpenseStatus.PREPARING&&r.has("serviceFee")||e.getStatus()!=RegistrationExpenseStatus.PREPARING&&r.has("assignedStaffId"))throw new RegistrationExpenseException(422,"REGISTRATION_EXPENSE_LOCKED");var tax=r.has("taxFeeEstimated")?money(r.getTaxFeeEstimated()):e.getTaxFeeEstimated();var plate=r.has("plateFeeEstimated")?money(r.getPlateFeeEstimated()):e.getPlateFeeEstimated();var inspection=r.has("inspectionFeeEstimated")?money(r.getInspectionFeeEstimated()):e.getInspectionFeeEstimated();var service=r.has("serviceFee")?money(r.getServiceFee()):e.getServiceFee();ensureEstimatedTotal(tax,plate,inspection,service);boolean ch=false;if(!eq(e.getTaxFeeEstimated(),tax)){e.setTaxFeeEstimated(tax);ch=true;}if(!eq(e.getPlateFeeEstimated(),plate)){e.setPlateFeeEstimated(plate);ch=true;}if(!eq(e.getInspectionFeeEstimated(),inspection)){e.setInspectionFeeEstimated(inspection);ch=true;}if(!eq(e.getServiceFee(),service)){e.setServiceFee(service);ch=true;}if(r.has("assignedStaffId")&&!Objects.equals(e.getAssignedStaffId(),r.getAssignedStaffId())){if(staff(a())&&!r.getAssignedStaffId().equals(a().userId()))throw new AccessDeniedException("assigned staff");e.setAssignedStaffId(r.getAssignedStaffId());ch=true;}if(r.has("notes")&&!Objects.equals(e.getNotes(),r.getNotes())){e.setNotes(r.getNotes());ch=true;}return ch?save(e):mapper.response(e);}
 @Transactional public RegistrationExpenseResponse status(UUID cid,RegistrationExpenseStatusRequest r){var c=contract(cid,true);var e=repo.findByContractId(cid).orElseThrow(()->new RegistrationExpenseException(404,"REGISTRATION_EXPENSE_NOT_FOUND"));if(e.getStatus()!=RegistrationExpenseStatus.PREPARING||!"SUBMITTED".equals(r.getStatus()))throw new RegistrationExpenseException(422,"REGISTRATION_EXPENSE_STATUS_TRANSITION_INVALID");e.setStatus(RegistrationExpenseStatus.SUBMITTED);return save(e);}
 public RegistrationExpenseResponse syncTotals(UUID id){
  if(!a().roles().contains("FINANCE_CASHIER"))throw new AccessDeniedException("FINANCE_CASHIER required");
  if(financeClient==null)throw new RegistrationExpenseException(503,"FINANCE_UNAVAILABLE");
  RegistrationExpense snapshot=inRead(()->{
   var e=find(id,false);
   var c=contracts.findById(e.getContractId()).orElseThrow(()->new ContractException(404,"CONTRACT_NOT_FOUND"));
   if(c.getContractStatus()==ContractStatus.CANCELLED)throw new RegistrationExpenseException(422,"CONTRACT_CANCELLED");
   if(e.getStatus()==RegistrationExpenseStatus.CANCELLED)throw new RegistrationExpenseException(422,"REGISTRATION_EXPENSE_LOCKED");
   return e;
  });
  var totals=financeClient.fetchLedgerTotals(id);
  if(totals==null||!id.equals(totals.registrationExpenseId()))throw new RegistrationExpenseException(502,"INVALID_FINANCE_RESPONSE");
  if(!snapshot.getContractId().equals(totals.contractId()))throw new RegistrationExpenseException(409,"REGISTRATION_EXPENSE_CONTRACT_MISMATCH");
  if(totals.collectionCount()==0&&totals.actualSpentCount()==0){
   return mapper.response(snapshot);
  }
  return inWrite(()->{
   var e=repo.lockById(id).orElseThrow(()->new RegistrationExpenseException(404,"REGISTRATION_EXPENSE_NOT_FOUND"));
   var c=contracts.lockById(e.getContractId()).orElseThrow(()->new ContractException(404,"CONTRACT_NOT_FOUND"));
   if(c.getContractStatus()==ContractStatus.CANCELLED)throw new RegistrationExpenseException(422,"CONTRACT_CANCELLED");
   if(e.getStatus()==RegistrationExpenseStatus.CANCELLED)throw new RegistrationExpenseException(422,"REGISTRATION_EXPENSE_LOCKED");
   BigDecimal incomingCollected=totals.collectionCount()>0?money(totals.totalCollected()):e.getTotalCollected();
   BigDecimal incomingSpent=totals.actualSpentCount()>0?money(totals.totalActualSpent()):e.getTotalActualSpent();
   BigDecimal currentCollected=e.getTotalCollected()==null?BigDecimal.ZERO.setScale(2):e.getTotalCollected();
   BigDecimal currentSpent=e.getTotalActualSpent();
   // Monotonic out-of-order guard: never let an older Finance snapshot overwrite a newer total.
   if(incomingCollected.compareTo(currentCollected)<0)return mapper.response(e);
   if(currentSpent!=null&&(incomingSpent==null||incomingSpent.compareTo(currentSpent)<0))return mapper.response(e);
   boolean sameCollected=eq(currentCollected,incomingCollected);
   boolean sameSpent=Objects.equals(currentSpent==null?null:currentSpent.stripTrailingZeros(),incomingSpent==null?null:incomingSpent.stripTrailingZeros());
   if(sameCollected&&sameSpent)return mapper.response(e);
   e.setTotalCollected(incomingCollected);
   e.setTotalActualSpent(incomingSpent);
   return save(e);
  });
 }
 private <T> T inRead(java.util.function.Supplier<T> s){return readTx==null?s.get():readTx.execute(tx->s.get());}
 private <T> T inWrite(java.util.function.Supplier<T> s){return writeTx==null?s.get():writeTx.execute(tx->s.get());}
 private RegistrationExpenseResponse save(RegistrationExpense e){var s=repo.saveAndFlush(e);em.refresh(s);return mapper.response(s);}
 private RegistrationExpense find(UUID id,boolean lock){return repo.findById(id).orElseThrow(()->new RegistrationExpenseException(404,"REGISTRATION_EXPENSE_NOT_FOUND"));}
 private SalesContract contract(UUID id,boolean lock){var a=a();var x=staff(a)?(lock?contracts.lockByIdAndOwner(id,a.userId()):contracts.findByIdAndSalesStaffId(id,a.userId())):(lock?contracts.lockById(id):contracts.findById(id));return x.orElseThrow(()->new ContractException(404,"CONTRACT_NOT_FOUND"));}
 private CurrentActor a(){return actors.current();}private static boolean staff(CurrentActor a){return !a.roles().contains("SALES_MANAGER")&&!a.roles().contains("GENERAL_MANAGER")&&!a.roles().contains("FINANCE_CASHIER");}
 private static boolean eq(BigDecimal a,BigDecimal b){return a.compareTo(b)==0;}private static void ensureEstimatedTotal(BigDecimal tax,BigDecimal plate,BigDecimal inspection,BigDecimal service){var total=tax.add(plate).add(inspection).add(service).setScale(2);if(total.compareTo(MAX_ESTIMATED_TOTAL)>0)throw new RegistrationExpenseException(422,"REGISTRATION_EXPENSE_AMOUNT_OUT_OF_RANGE");}private static BigDecimal money(BigDecimal v){if(v==null)throw new RegistrationExpenseException(400,"INVALID_REQUEST");BigDecimal n=v.stripTrailingZeros();if(n.scale()>2||n.signum()<0||n.compareTo(MAX_ESTIMATED_TOTAL)>0)throw new RegistrationExpenseException(n.compareTo(MAX_ESTIMATED_TOTAL)>0?422:400,n.compareTo(MAX_ESTIMATED_TOTAL)>0?"REGISTRATION_EXPENSE_AMOUNT_OUT_OF_RANGE":"INVALID_REQUEST");return n.setScale(2);}
 private String code(){int n=repo.maxCodeSuffix("^DKH-[0-9]{4}-[0-9]{4}$")+1;if(n>9999)throw new RegistrationExpenseException(409,"REGISTRATION_EXPENSE_CASE_CODE_CONFLICT");return String.format("DKH-%tY-%04d",new java.util.Date(),n);}
}

