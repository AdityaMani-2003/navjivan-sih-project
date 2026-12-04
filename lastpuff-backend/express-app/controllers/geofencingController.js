import GeoHotspot from "../models/GeoHotspot.js";
import CravingLog from "../models/CravingLog.js";
import SmokingProfile from "../models/SmokingProfile.js";

// Ensure index exists
GeoHotspot.init().catch(() => {});

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export const getNearbyHotspots = async (req, res, next) => {
  try {
    const lat = parseFloat(req.body.lat ?? req.query.lat);
    const lng = parseFloat(req.body.lng ?? req.query.lng);
    const radius = parseInt(req.body.radiusMeters ?? req.query.radius, 10) || 5000;

    if (isNaN(lat) || isNaN(lng)) {
      return res.json({ success: true, data: [] });
    }

    const hotspots = await GeoHotspot.find({
      location: {
        $near: {
          $geometry: { type: "Point", coordinates: [lng, lat] },
          $maxDistance: Math.min(radius, 50000), // Cap max search radius to 50km
        },
      },
    })
      .limit(50)
      .lean();

    res.json({ success: true, data: hotspots });
  } catch (err) {
    next(err);
  }
};

export const addHotspot = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    const { lat, lng, latitude, longitude, label, name, type } = req.body;

    const finalLat = parseFloat(lat ?? latitude);
    const finalLng = parseFloat(lng ?? longitude);

    if (isNaN(finalLat) || isNaN(finalLng) || finalLat < -90 || finalLat > 90 || finalLng < -180 || finalLng > 180) {
      return res.status(422).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Valid latitude (-90 to 90) and longitude (-180 to 180) are required",
        },
        message: "Valid coordinates required",
      });
    }

    const hotspot = await GeoHotspot.create({
      location: {
        type: "Point",
        coordinates: [finalLng, finalLat],
      },
      label: (label || name || "Smoking Zone").slice(0, 100),
      type: type || "smoking_zone",
      addedBy: userId,
    });

    res.status(201).json({ success: true, data: hotspot });
  } catch (err) {
    next(err);
  }
};

export const checkEntry = async (req, res, next) => {
  try {
    const { lat, lng, latitude: lLat, longitude: lLng } = req.body;
    const latitude = parseFloat(lat ?? lLat);
    const longitude = parseFloat(lng ?? lLng);

    if (isNaN(latitude) || isNaN(longitude)) {
      return res.json({ success: true, data: { inHotspot: false, hotspot: null } });
    }

    // Check if within 50 meters of any smoking zone
    const nearby = await GeoHotspot.findOne({
      location: {
        $near: {
          $geometry: { type: "Point", coordinates: [longitude, latitude] },
          $maxDistance: 50,
        },
      },
    }).lean();

    res.json({
      success: true,
      data: {
        inHotspot: !!nearby,
        hotspot: nearby || null,
        warning: nearby
          ? `Warning: You entered a high-risk ${nearby.label} zone. Take deep breaths!`
          : null,
      },
      inHotspot: !!nearby,
      hotspot: nearby || null,
    });
  } catch (err) {
    next(err);
  }
};

export const deleteHotspot = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    const { id } = req.params;

    const hotspot = await GeoHotspot.findById(id);
    if (!hotspot) {
      return res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Hotspot not found" },
      });
    }

    if (hotspot.addedBy && String(hotspot.addedBy) !== String(userId)) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "You can only delete hotspots you created" },
      });
    }

    await GeoHotspot.deleteOne({ _id: id });
    return res.json({ success: true, data: { deletedId: id } });
  } catch (err) {
    next(err);
  }
};

// POST /api/v1/geofencing/detect — Hotspot Detection Model
export const detectHotspotRisk = async (req, res, next) => {
  try {
    const userId = req.user?._id;
    const { lat, lng, latitude: lLat, longitude: lLng, localHour } = req.body;
    const latitude = parseFloat(lat ?? lLat);
    const longitude = parseFloat(lng ?? lLng);

    if (isNaN(latitude) || isNaN(longitude)) {
      return res.status(422).json({
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Valid latitude and longitude are required" },
      });
    }

    const [nearbyHotspots, recentCravings, smokingProfile] = await Promise.all([
      GeoHotspot.find({
        location: {
          $near: {
            $geometry: { type: "Point", coordinates: [longitude, latitude] },
            $maxDistance: 500,
          },
        },
      })
        .limit(10)
        .lean(),
      CravingLog.find({ userId }).sort({ timestamp: -1 }).limit(30).lean(),
      SmokingProfile.findOne({ userId }).lean(),
    ]);

    const currentHour = Number.isFinite(Number(localHour)) ? Number(localHour) : new Date().getHours();
    const factors = [];
    let riskScore = 0;

    let nearestHotspot = null;
    let nearestDistanceMeters = null;

    if (nearbyHotspots.length > 0) {
      const enriched = nearbyHotspots.map((h) => {
        const [hLng, hLat] = h.location?.coordinates || [0, 0];
        return {
          ...h,
          distanceMeters: haversineMeters(latitude, longitude, hLat, hLng),
        };
      });
      enriched.sort((a, b) => a.distanceMeters - b.distanceMeters);
      nearestHotspot = enriched[0];
      nearestDistanceMeters = nearestHotspot.distanceMeters;

      if (nearestDistanceMeters <= 100) {
        riskScore += 65;
        factors.push(`Inside ${nearestHotspot.label} geofence (${nearestDistanceMeters}m away)`);
      } else if (nearestDistanceMeters <= 250) {
        riskScore += 45;
        factors.push(`Approaching ${nearestHotspot.label} (${nearestDistanceMeters}m away)`);
      } else {
        riskScore += 25;
        factors.push(`${nearbyHotspots.length} hotspot(s) within 500m`);
      }
    }

    // Temporal craving pattern check (±1 hour of historical cravings)
    const hourMatches = recentCravings.filter((c) => {
      const h = new Date(c.timestamp || c.createdAt).getHours();
      return Math.abs(h - currentHour) <= 1;
    }).length;

    if (hourMatches >= 3) {
      riskScore += 25;
      factors.push(`High-frequency craving hour (${hourMatches} past cravings around ${currentHour}:00)`);
    } else if (hourMatches >= 1) {
      riskScore += 12;
      factors.push(`Past craving logged around ${currentHour}:00`);
    }

    // Morning/after-meal trigger alignment
    const triggers = smokingProfile?.triggers || [];
    if (triggers.includes("after_meals") && ((currentHour >= 13 && currentHour <= 14) || (currentHour >= 20 && currentHour <= 21))) {
      riskScore += 10;
      factors.push("Post-meal trigger window active");
    }

    riskScore = Math.min(100, riskScore);
    const riskLevel =
      riskScore >= 70 ? "critical" : riskScore >= 45 ? "high" : riskScore >= 20 ? "moderate" : "low";

    const recommendedAction =
      riskScore >= 45 ? "Start 4-7-8 Breathing or open SOS Shield" : "Stay hydrated and keep moving";

    return res.json({
      success: true,
      data: {
        riskScore,
        riskLevel,
        inHotspot: nearestDistanceMeters !== null && nearestDistanceMeters <= 100,
        nearestHotspot,
        nearestDistanceMeters,
        nearbyCount: nearbyHotspots.length,
        factors,
        recommendedAction,
      },
    });
  } catch (err) {
    next(err);
  }
};

export default {
  getNearbyHotspots,
  addHotspot,
  checkEntry,
  deleteHotspot,
  detectHotspotRisk,
};
