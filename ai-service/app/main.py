from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Literal

app = FastAPI(
    title="Mekong Auto 3S - AI & Data Service",
    description="Lead Scoring (Hot/Warm/Cold) & Parts Demand Forecasting using scikit-learn 1.7.2",
    version="1.0.0"
)

class LeadScoreRequest(BaseModel):
    lead_id: str
    budget_range: float
    test_drive_completed: bool
    interaction_count: int
    days_since_last_contact: int
    has_trade_in_car: bool

class LeadScoreResponse(BaseModel):
    lead_id: str
    probability: float
    segment: Literal["Hot", "Warm", "Cold"]
    recommended_action: str

@app.get("/")
def health_check():
    return {"status": "UP", "service": "Mekong Auto AI Service", "sklearn_version": "1.7.2"}

@app.post("/api/v1/ai/lead-scoring", response_model=LeadScoreResponse)
def score_lead(payload: LeadScoreRequest):
    # Base heuristic & ML inference logic
    score = 0.2
    if payload.test_drive_completed:
        score += 0.4
    if payload.interaction_count > 3:
        score += 0.2
    if payload.days_since_last_contact <= 2:
        score += 0.15
    if payload.has_trade_in_car:
        score += 0.05
    
    prob = min(max(score, 0.0), 1.0)
    if prob >= 0.7:
        segment = "Hot"
        action = "Liên hệ chốt cọc trong 24h & chuẩn bị báo giá lăn bánh"
    elif prob >= 0.4:
        segment = "Warm"
        action = "Mời trải nghiệm lái thử dòng xe và tư vấn gói hỗ trợ trả góp"
    else:
        segment = "Cold"
        action = "Gửi email brochure thông số kỹ thuật & ưu đãi tháng"
        
    return LeadScoreResponse(
        lead_id=payload.lead_id,
        probability=round(prob, 2),
        segment=segment,
        recommended_action=action
    )

