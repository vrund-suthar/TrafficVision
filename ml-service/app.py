"""Traffic prediction service.

The model is a Random Forest trained on SYNTHETIC data that follows a typical
city pattern (morning/evening peaks, quieter weekends). To use real data,
replace make_data() with rows loaded from the traffic_data table.
"""
import numpy as np
from flask import Flask, jsonify, request
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error
from sklearn.model_selection import train_test_split


def make_data(n=6000, seed=42):
    rng = np.random.default_rng(seed)
    hour = rng.integers(0, 24, n)
    day = rng.integers(0, 7, n)  # 0 = Sunday
    capacity = rng.integers(100, 501, n)
    load = np.where(hour < 6, 0.1, 0.4)
    load = np.where(((hour >= 8) & (hour <= 11)) | ((hour >= 17) & (hour <= 20)), 0.75, load)
    load = np.where((day == 0) | (day == 6), load * 0.7, load)
    vehicles = np.clip(load + rng.normal(0, 0.07, n), 0.02, 1.1) * capacity
    return np.column_stack([hour, day, capacity]), vehicles


X, y = make_data()
X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
model = RandomForestRegressor(n_estimators=80, min_samples_leaf=3, random_state=42)
model.fit(X_train, y_train)
print("Model ready. Test MAE (synthetic data):", round(mean_absolute_error(y_test, model.predict(X_test)), 1))

app = Flask(__name__)


@app.get("/predict")
def predict():
    try:
        row = [int(request.args[k]) for k in ("hour", "day", "capacity")]
    except (KeyError, ValueError):
        return jsonify(error="hour, day and capacity are required"), 400
    return jsonify(vehicles=int(round(model.predict([row])[0])))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5001)
