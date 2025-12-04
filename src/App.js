import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { Info, Settings, Play, Pause } from 'lucide-react';

/**
 * Procedural Texture Generator
 * Creates a simple Earth-like texture using canvas noise to avoid external asset dependencies.
 */
const createEarthTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Ocean
  ctx.fillStyle = '#1e4066'; // Deep blue
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Simple procedural continents (noise-like blobs)
  ctx.fillStyle = '#4da159'; // Green land
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const radius = 30 + Math.random() * 80;
    
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    
    // Add some variation
    ctx.beginPath();
    ctx.arc(x + 20, y + 10, radius * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  for (let i = 0; i < 100; i++) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const w = 20 + Math.random() * 100;
    const h = 10 + Math.random() * 30;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  return texture;
};

const App = () => {
  const mountRef = useRef(null);
  const [year, setYear] = useState(2000);
  const [isPlaying, setIsPlaying] = useState(true);
  
  // Scene references to update inside the loop
  const sceneRef = useRef(null);
  const earthRef = useRef(null);
  const moonRef = useRef(null);
  const satellitesRef = useRef([]);
  const cloudsRef = useRef(null);
  const sunRef = useRef(null);
  
  // Store shared materials/geometry for dynamic addition
  const satGeometryRef = useRef(null);
  const satMaterialRef = useRef(null);

  // Interaction state
  const isDragging = useRef(false);
  const previousMousePosition = useRef({ x: 0, y: 0 });
  const cameraAngle = useRef({ theta: 0, phi: Math.PI / 2.5 }); // Start slightly above equator

  useEffect(() => {
    // --- 1. SETUP ---
    const width = mountRef.current.clientWidth;
    const height = mountRef.current.clientHeight;

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    
    // Starfield background
    const starGeometry = new THREE.BufferGeometry();
    const starCount = 2000;
    const starPos = new Float32Array(starCount * 3);
    for(let i=0; i<starCount*3; i++) {
      starPos[i] = (Math.random() - 0.5) * 600;
    }
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 0.5, transparent: true, opacity: 0.8 });
    const stars = new THREE.Points(starGeometry, starMaterial);
    scene.add(stars);

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    // Initial position based on spherical coords
    const updateCameraPosition = () => {
      const radius = 60;
      camera.position.x = radius * Math.sin(cameraAngle.current.phi) * Math.cos(cameraAngle.current.theta);
      camera.position.y = radius * Math.cos(cameraAngle.current.phi);
      camera.position.z = radius * Math.sin(cameraAngle.current.phi) * Math.sin(cameraAngle.current.theta);
      camera.lookAt(0, 0, 0);
    };
    updateCameraPosition();

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    mountRef.current.appendChild(renderer.domElement);

    // --- 2. LIGHTING ---
    const ambientLight = new THREE.AmbientLight(0x333333);
    scene.add(ambientLight);

    // Sun Light (Directional from top left)
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.5);
    sunLight.position.set(-50, 30, 20);
    scene.add(sunLight);

    // --- 3. OBJECTS ---

    // SUN (Visual representation in background)
    const sunGeo = new THREE.SphereGeometry(4, 32, 32);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 }); // Yellow/Orange
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(-50, 30, 20); // Match light position
    scene.add(sunMesh);
    
    // Add glow sprite to sun
    const spriteMaterial = new THREE.SpriteMaterial({ 
      color: 0xffaa00, 
      map: new THREE.CanvasTexture(generateGlowTexture()), 
      transparent: true, 
      blending: THREE.AdditiveBlending 
    });
    const sunGlow = new THREE.Sprite(spriteMaterial);
    sunGlow.scale.set(20, 20, 1.0);
    sunMesh.add(sunGlow);
    sunRef.current = sunMesh;

    // EARTH
    const earthGeo = new THREE.SphereGeometry(10, 64, 64);
    const earthTex = createEarthTexture();
    const earthMat = new THREE.MeshPhongMaterial({ 
      map: earthTex,
      shininess: 5,
      specular: new THREE.Color(0x222222)
    });
    const earth = new THREE.Mesh(earthGeo, earthMat);
    scene.add(earth);
    earthRef.current = earth;

    // CLOUDS (Slightly larger sphere)
    const cloudGeo = new THREE.SphereGeometry(10.2, 64, 64);
    const cloudMat = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide
    });
    const clouds = new THREE.Mesh(cloudGeo, cloudMat);
    earth.add(clouds);
    cloudsRef.current = clouds;

    // MOON
    const moonGeo = new THREE.SphereGeometry(2.5, 32, 32);
    const moonMat = new THREE.MeshPhongMaterial({ color: 0x888888 });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    scene.add(moon);
    moonRef.current = { mesh: moon, angle: 0, distance: 35, speed: 0.005 };

    // SATELLITE INIT (Resources only)
    satGeometryRef.current = new THREE.SphereGeometry(0.1, 8, 8);
    satMaterialRef.current = new THREE.MeshBasicMaterial({ color: 0x00ffff }); // Cyan


    // --- 4. ANIMATION LOOP ---
    let animationFrameId;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      // Rotate Earth
      if (earthRef.current) {
        earthRef.current.rotation.y += 0.002;
      }
      
      // Rotate Clouds
      if (cloudsRef.current) {
        cloudsRef.current.rotation.y += 0.0025;
      }

      // Orbit Moon
      if (moonRef.current) {
        const m = moonRef.current;
        m.angle += m.speed;
        m.mesh.position.x = Math.cos(m.angle) * m.distance;
        m.mesh.position.z = Math.sin(m.angle) * m.distance;
        m.mesh.rotation.y += 0.01;
      }

      // Orbit Satellites
      satellitesRef.current.forEach(sat => {
        sat.angle += sat.speed;
        
        // Calculate position based on inclination
        // Basic circular orbit on XZ plane, then rotated by inclination
        const x = Math.cos(sat.angle) * sat.distance;
        const z = Math.sin(sat.angle) * sat.distance;
        
        // Apply inclination (rotate around X axis effectively, but we do it manually for control)
        // Simplified: mix Y and Z based on inclination
        const y = z * Math.sin(sat.inclination);
        const finalZ = z * Math.cos(sat.inclination);
        
        sat.mesh.position.set(x, y, finalZ);
      });

      // Update Camera (Mouse interaction)
      updateCameraPosition();

      renderer.render(scene, camera);
    };

    animate();


    // --- 5. EVENT LISTENERS (Resize & Interaction) ---
    const handleResize = () => {
      if (!mountRef.current) return;
      const w = mountRef.current.clientWidth;
      const h = mountRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const onMouseDown = (e) => {
      isDragging.current = true;
      previousMousePosition.current = { x: e.clientX, y: e.clientY };
    };

    const onMouseMove = (e) => {
      if (!isDragging.current) return;
      
      const deltaMove = {
        x: e.clientX - previousMousePosition.current.x,
        y: e.clientY - previousMousePosition.current.y
      };

      const rotationSpeed = 0.005;
      cameraAngle.current.theta -= deltaMove.x * rotationSpeed;
      cameraAngle.current.phi -= deltaMove.y * rotationSpeed;

      // Clamp phi to avoid flipping
      cameraAngle.current.phi = Math.max(0.1, Math.min(Math.PI - 0.1, cameraAngle.current.phi));

      previousMousePosition.current = { x: e.clientX, y: e.clientY };
    };

    const onMouseUp = () => {
      isDragging.current = false;
    };

    // Touch events for mobile
    const onTouchStart = (e) => {
      if (e.touches.length === 1) {
        isDragging.current = true;
        previousMousePosition.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }
    };
    const onTouchMove = (e) => {
        if (!isDragging.current || e.touches.length !== 1) return;
        const deltaMove = {
          x: e.touches[0].clientX - previousMousePosition.current.x,
          y: e.touches[0].clientY - previousMousePosition.current.y
        };
        const rotationSpeed = 0.005;
        cameraAngle.current.theta -= deltaMove.x * rotationSpeed;
        cameraAngle.current.phi -= deltaMove.y * rotationSpeed;
        cameraAngle.current.phi = Math.max(0.1, Math.min(Math.PI - 0.1, cameraAngle.current.phi));
        previousMousePosition.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onTouchEnd = () => isDragging.current = false;


    const domElement = mountRef.current;
    domElement.addEventListener('mousedown', onMouseDown);
    domElement.addEventListener('mousemove', onMouseMove);
    domElement.addEventListener('mouseup', onMouseUp);
    domElement.addEventListener('mouseleave', onMouseUp);
    domElement.addEventListener('touchstart', onTouchStart, {passive: false});
    domElement.addEventListener('touchmove', onTouchMove, {passive: false});
    domElement.addEventListener('touchend', onTouchEnd);


    // Cleanup
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      if (domElement) {
        domElement.removeEventListener('mousedown', onMouseDown);
        domElement.removeEventListener('mousemove', onMouseMove);
        domElement.removeEventListener('mouseup', onMouseUp);
        domElement.removeEventListener('mouseleave', onMouseUp);
        domElement.removeEventListener('touchstart', onTouchStart);
        domElement.removeEventListener('touchmove', onTouchMove);
        domElement.removeEventListener('touchend', onTouchEnd);
        if (renderer.domElement) {
             domElement.removeChild(renderer.domElement);
        }
      }
      // Dispose geometries/materials to avoid leaks
      earthGeo.dispose(); earthMat.dispose();
      moonGeo.dispose(); moonMat.dispose();
      satGeometryRef.current?.dispose();
      satMaterialRef.current?.dispose();
    };
  }, []); // Run once on mount


  // --- Manage Satellite Population based on Year ---
  useEffect(() => {
    if (!sceneRef.current || !satGeometryRef.current || !satMaterialRef.current) return;

    // Dynamic scale: 
    // Year 2000: ~5
    // Year 2030: ~150
    // Formula: 5 + (Year - 2000) * 5
    const targetCount = Math.floor(5 + (year - 2000) * 15);
    
    const currentSatellites = satellitesRef.current;
    const scene = sceneRef.current;

    // ADD satellites if needed
    if (currentSatellites.length < targetCount) {
        const countToAdd = targetCount - currentSatellites.length;
        for (let i = 0; i < countToAdd; i++) {
            const mesh = new THREE.Mesh(satGeometryRef.current, satMaterialRef.current);
            
            // Random orbit properties
            const distance = 14 + Math.random() * 8; // Between 14 and 22 units
            const speed = 0.01 + Math.random() * 0.02;
            const inclination = (Math.random() - 0.5) * Math.PI; // Tilt
            const phase = Math.random() * Math.PI * 2; // Starting position
            
            // Orbit Path Visualization (Line)
            const orbitCurve = new THREE.EllipseCurve(0, 0, distance, distance, 0, 2 * Math.PI, false, 0);
            const points = orbitCurve.getPoints(64);
            const orbitGeo = new THREE.BufferGeometry().setFromPoints(points);
            orbitGeo.rotateX(Math.PI / 2); // Lay flat
            orbitGeo.rotateZ(inclination); // Tilt
            const orbitMat = new THREE.LineBasicMaterial({ color: 0x335566, transparent: true, opacity: 0.3 });
            const orbitLine = new THREE.LineLoop(orbitGeo, orbitMat);
            
            scene.add(orbitLine);
            scene.add(mesh);
            
            currentSatellites.push({ 
                mesh, 
                orbitLine,
                distance, 
                speed, 
                inclination, 
                phase,
                angle: phase
            });
        }
    } 
    // REMOVE satellites if needed
    else if (currentSatellites.length > targetCount) {
        const countToRemove = currentSatellites.length - targetCount;
        for (let i = 0; i < countToRemove; i++) {
            const sat = currentSatellites.pop(); // Remove from array
            
            // Remove from scene and memory
            scene.remove(sat.mesh);
            scene.remove(sat.orbitLine);
            sat.orbitLine.geometry.dispose();
            sat.orbitLine.material.dispose();
        }
    }
  }, [year]);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden select-none font-sans">
      {/* 3D Container */}
      <div ref={mountRef} className="w-full h-full cursor-move" />

      {/* Legend Card */}
      <div className="absolute top-6 right-6 bg-slate-900/80 backdrop-blur-md p-4 rounded-xl border border-slate-700 shadow-2xl w-48 animate-fade-in">
        <h3 className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-3">Orbital Objects</h3>
        <div className="space-y-3">
          <LegendItem color="bg-yellow-400" label="Sun" />
          <LegendItem color="bg-blue-500" label="Earth" />
          <LegendItem color="bg-gray-400" label="Moon" />
          <LegendItem color="bg-cyan-400" label="Satellites" />
        </div>
      </div>

      {/* Main Controls - Bottom */}
      <div className="absolute bottom-10 left-1/2 -translate-x-1/2 w-11/12 max-w-2xl bg-slate-900/90 backdrop-blur-xl p-6 rounded-2xl border border-slate-700 shadow-2xl flex flex-col gap-4">
        
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-4">
             <span className="text-4xl font-mono font-bold text-white tracking-tighter">
                {year}
             </span>
             <span className="text-slate-400 text-sm font-medium bg-slate-800 px-2 py-1 rounded">
                SIMULATION YEAR
             </span>
          </div>
          
          <button 
            onClick={() => setIsPlaying(!isPlaying)}
            className="p-3 rounded-full bg-blue-600 hover:bg-blue-500 text-white transition-colors shadow-lg shadow-blue-900/50"
          >
            {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>
        </div>

        {/* Custom Slider */}
        <div className="relative h-2 bg-slate-700 rounded-full w-full">
            <input 
              type="range" 
              min="2000" 
              max="2030" 
              value={year} 
              onChange={(e) => setYear(parseInt(e.target.value))}
              className="absolute w-full h-full opacity-0 cursor-pointer z-10"
            />
            <div 
              className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-600 to-cyan-400 rounded-full transition-all duration-75"
              style={{ width: `${((year - 2000) / 30) * 100}%` }}
            />
            <div 
              className="absolute top-1/2 -translate-y-1/2 w-6 h-6 bg-white border-4 border-slate-900 rounded-full shadow-lg pointer-events-none transition-all duration-75"
              style={{ left: `${((year - 2000) / 30) * 100}%`, transform: `translate(-50%, -50%)` }}
            />
        </div>
        
        <div className="flex justify-between text-xs text-slate-500 font-mono mt-1">
            <span>2000</span>
            <span>2015</span>
            <span>2030</span>
        </div>
      </div>
      
      {/* Instructions */}
      <div className="absolute top-6 left-6 text-white/30 text-xs font-mono pointer-events-none">
        DRAG TO ROTATE VIEW
      </div>
    </div>
  );
};

// Helper Component for Legend
const LegendItem = ({ color, label }) => (
  <div className="flex items-center gap-3">
    <div className={`w-3 h-3 rounded-full ${color} shadow-[0_0_8px_rgba(0,0,0,0.5)]`} />
    <span className="text-slate-200 text-sm font-medium">{label}</span>
  </div>
);

// Helper for Sun Glow Texture
function generateGlowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255, 200, 100, 1)');
    gradient.addColorStop(0.4, 'rgba(255, 150, 0, 0.5)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    return canvas;
}

export default App;