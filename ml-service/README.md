# Saitronics ML Microservice (`ml-service`)

Dedicated Python ML service powering:
1. **Help Me Choose (`POST /recommend`)**: Hybrid ML recommendation engine combining the trained intent classifier on custom notes, TF-IDF semantic matching, quantitative hardware extraction (MP, mAh, W, Hz, zoom, display size, chip tier), Bayesian rating & real showroom order sales priors.
2. **Trained Smart Search Reranker (`POST /search`)**: Trained Word + Char-NGram Multinomial Naive Bayes + TF-IDF Centroid intent classifier (`artifacts/search_intent_model.json`) paired with 500+ SKU BM25 + TF-IDF cosine semantic search, domain synonym expansion, typo matching, and hardware-attribute affinity scoring.
3. **Device Comparison Intelligence (`POST /compare`)**: Automated winner badges (`Best Overall`, `Best Value`, `Best Camera`, `Best Battery`, `Top Performance`), plain-English verdicts, and 4 cosine-similar alternatives.
4. **On-Demand Training (`POST /train` / `train.py`)**: Trains and evaluates (5-fold stratified CV) the search intent model and saves weights to `artifacts/search_intent_model.json`.

## Commands
- Train & evaluate ML model: `npm run train` or `python train.py`
- Start server (port `8001` by default): `npm run dev` or `python server.py`
- Run unit tests (500+ SKU benchmark & trained intent tests): `npm test`
