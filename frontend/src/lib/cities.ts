/**
 * Offline city detection: nearest of India's larger cities to a GPS fix.
 * Nothing leaves the device; precise locality (area) is typed by the user.
 */
const CITIES: [string, number, number][] = [
  ['Bengaluru', 12.9716, 77.5946], ['Mumbai', 19.076, 72.8777], ['Delhi', 28.6139, 77.209], ['Hyderabad', 17.385, 78.4867],
  ['Chennai', 13.0827, 80.2707], ['Kolkata', 22.5726, 88.3639], ['Pune', 18.5204, 73.8567], ['Ahmedabad', 23.0225, 72.5714],
  ['Jaipur', 26.9124, 75.7873], ['Surat', 21.1702, 72.8311], ['Lucknow', 26.8467, 80.9462], ['Kanpur', 26.4499, 80.3319],
  ['Nagpur', 21.1458, 79.0882], ['Indore', 22.7196, 75.8577], ['Bhopal', 23.2599, 77.4126], ['Visakhapatnam', 17.6868, 83.2185],
  ['Patna', 25.5941, 85.1376], ['Vadodara', 22.3072, 73.1812], ['Ghaziabad', 28.6692, 77.4538], ['Ludhiana', 30.901, 75.8573],
  ['Agra', 27.1767, 78.0081], ['Nashik', 19.9975, 73.7898], ['Faridabad', 28.4089, 77.3178], ['Meerut', 28.9845, 77.7064],
  ['Rajkot', 22.3039, 70.8022], ['Varanasi', 25.3176, 82.9739], ['Srinagar', 34.0837, 74.7973], ['Aurangabad', 19.8762, 75.3433],
  ['Amritsar', 31.634, 74.8723], ['Navi Mumbai', 19.033, 73.0297], ['Thane', 19.2183, 72.9781], ['Ranchi', 23.3441, 85.3096],
  ['Coimbatore', 11.0168, 76.9558], ['Jabalpur', 23.1815, 79.9864], ['Gwalior', 26.2183, 78.1828], ['Vijayawada', 16.5062, 80.648],
  ['Jodhpur', 26.2389, 73.0243], ['Madurai', 9.9252, 78.1198], ['Raipur', 21.2514, 81.6296], ['Kota', 25.2138, 75.8648],
  ['Guwahati', 26.1445, 91.7362], ['Chandigarh', 30.7333, 76.7794], ['Mysuru', 12.2958, 76.6394], ['Thiruvananthapuram', 8.5241, 76.9366],
  ['Kochi', 9.9312, 76.2673], ['Kozhikode', 11.2588, 75.7804], ['Mangaluru', 12.9141, 74.856], ['Hubballi', 15.3647, 75.124],
  ['Belagavi', 15.8497, 74.4977], ['Tiruchirappalli', 10.7905, 78.7047], ['Salem', 11.6643, 78.146], ['Bhubaneswar', 20.2961, 85.8245],
  ['Dehradun', 30.3165, 78.0322], ['Noida', 28.5355, 77.391], ['Gurugram', 28.4595, 77.0266], ['Udaipur', 24.5854, 73.7125],
  ['Panaji', 15.4909, 73.8278], ['Shimla', 31.1048, 77.1734], ['Puducherry', 11.9416, 79.8083], ['Tirupati', 13.6288, 79.4192],
]

function km(aLat: number, aLng: number, bLat: number, bLng: number) {
  const r = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** Nearest listed city within 60 km, or null (then the user types it). */
export function nearestCity(lat: number, lng: number): string | null {
  let best: [string, number] | null = null
  for (const [name, cLat, cLng] of CITIES) {
    const d = km(lat, lng, cLat, cLng)
    if (!best || d < best[1]) best = [name, d]
  }
  return best && best[1] <= 60 ? best[0] : null
}

export const CITY_NAMES = CITIES.map(([n]) => n).sort()

export function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('Location is not available on this device')); return }
    navigator.geolocation.getCurrentPosition(resolve, (e) => reject(new Error(
      e.code === e.PERMISSION_DENIED ? 'Location permission was denied. You can type your city instead.' : 'Could not get your location. You can type your city instead.',
    )), { timeout: 10000, maximumAge: 300000 })
  })
}
