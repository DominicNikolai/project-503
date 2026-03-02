import gsap from 'https://cdn.skypack.dev/gsap@3.13.0';
import Draggable from 'https://cdn.skypack.dev/gsap@3.13.0/Draggable';
import { Pane } from 'https://cdn.skypack.dev/tweakpane@4.0.4';
gsap.registerPlugin(Draggable);

const config = {
  theme: 'system',
  debug: false,
  rotation: -20,
  rotationY: 37.5,
  rotationX: 75,
  distance: 2,
  rings: false,
  device: false
};

const ctrl = new Pane({
  title: 'config',
  expanded: true
});

let reduced;
const update = () => {
  document.documentElement.dataset.theme = config.theme;
  document.documentElement.dataset.debug = config.debug;
  document.documentElement.dataset.device = config.device;
  document.documentElement.dataset.rings = config.rings;
  document.documentElement.style.setProperty('--rotation', config.rotation);
  document.documentElement.style.setProperty('--rotation-y', config.rotationY);
  document.documentElement.style.setProperty('--rotation-x', config.rotationX);
  document.documentElement.style.setProperty('--distance', config.distance);
  reduced.disabled = !config.device;
};

const sync = event => {
  if (
    !document.startViewTransition ||
    event.target.controller.view.labelElement.innerText !== 'theme'
  )
    return update();
  document.startViewTransition(() => update());
};

ctrl.addBinding(config, 'rotation', {
  min: -30,
  max: 30,
  step: 1,
  label: 'rotation'
});

ctrl.addBinding(config, 'rotationY', {
  min: -90,
  max: 90,
  step: 1,
  label: 'y(deg)'
});

ctrl.addBinding(config, 'rotationX', {
  min: -90,
  max: 90,
  step: 1,
  label: 'x(deg)'
});

ctrl.addBinding(config, 'distance', {
  min: 0,
  max: 4,
  step: 0.1,
  label: 'dist(rem)'
});
ctrl.addBinding(config, 'debug');
ctrl.addBinding(config, 'device');
reduced = ctrl.addBinding(config, 'rings', {
  label: 'reduced',
  disabled: !config.device
});
ctrl.addBinding(config, 'theme', {
  label: 'theme',
  options: {
    system: 'system',
    light: 'light',
    dark: 'dark'
  }
});

ctrl.on('change', sync);
update();

// make tweakpane panel draggable
const tweakClass = 'div.tp-dfwv';
const d = Draggable.create(tweakClass, {
  type: 'x,y',
  allowEventDefault: true,
  trigger: tweakClass + ' button.tp-rotv_b'
});
document.querySelector(tweakClass).addEventListener('dblclick', () => {
  gsap.to(tweakClass, {
    x: `+=${d[0].x * -1}`,
    y: `+=${d[0].y * -1}`,
    onComplete: () => {
      gsap.set(tweakClass, { clearProps: 'all' });
    }
  });
});

// parallax stuff
const section = document.querySelector('section');
const debug = document.querySelector('.debug span');
// Throttle pointer events with RAF
let pointerRafId = null;
section.addEventListener('pointermove', event => {
  if (config.device) return;

  if (!pointerRafId) {
    pointerRafId = requestAnimationFrame(() => {
      const rect = section.getBoundingClientRect();
      const x = gsap.utils.clamp(
        -1,
        1,
        ((event.clientX - rect.left) / rect.width) * 2 - 1
      );
      const y = gsap.utils.clamp(
        -1,
        1,
        ((event.clientY - rect.top) / rect.height) * 2 - 1
      );

      const xStr = x.toFixed(2);
      const yStr = y.toFixed(2);

      debug.innerText = `x: ${xStr}; y: ${yStr}`;

      // Direct CSS update
      section.style.setProperty('--x', xStr);
      section.style.setProperty('--y', yStr);

      pointerRafId = null;
    });
  }
});

// Device orientation mapping configuration
const deviceMapping = {
  // -1, 0, 1, beta === barrel, gamma === turnstile
  beta: {
    min: 90,
    center: 45,
    max: 30

    // min: 135,
    // center: 90,
    // max: 55
  },
  gamma: {
    min: 35,
    center: 0,
    max: -35
  },
  // Deadzone to prevent micro-jitters (in output units, not degrees)
  deadzone: 0.02,
  // Smoothing factor (0 = no smoothing, 0.9 = heavy smoothing)
  // Increase this if movement is too jumpy, decrease if it feels laggy
  smoothing: 0.3,
  // Maximum allowed jump per frame (in output units)
  // Prevents sudden jumps from -1 to 1, smaller = more limited movement
  maxJump: 0.5
};

// Map device orientation value to -1 to 1 range with inverted range support
const mapOrientation = (value, { min, center, max }) => {
  // Handle inverted ranges (min > max)
  const isInverted = min > max;

  // Clamp input value to the defined range to prevent jumps
  if (isInverted) {
    // For inverted ranges, clamp between max and min (since max < min)
    value = gsap.utils.clamp(max, min, value);

    // For inverted ranges, flip the logic
    if (value >= center) {
      return gsap.utils.mapRange(min, center, -1, 0, value);
    } else {
      return gsap.utils.mapRange(center, max, 0, 1, value);
    }
  } else {
    // Normal range - clamp between min and max
    value = gsap.utils.clamp(min, max, value);

    if (value <= center) {
      return gsap.utils.mapRange(min, center, -1, 0, value);
    } else {
      return gsap.utils.mapRange(center, max, 0, 1, value);
    }
  }
};

// Cache orientation check
let cachedOrientation = null;
const checkOrientation = () => {
  cachedOrientation = window.matchMedia('(orientation: landscape)').matches;
};
window.addEventListener('orientationchange', checkOrientation);
checkOrientation(); // Initial check

// Throttle mechanism using requestAnimationFrame
let rafId = null;
let latestEvent = null;
let lastX = null;
let lastY = null;
let smoothedX = null;
let smoothedY = null;

// Process device orientation with RAF throttling
const processDeviceOrientation = () => {
  if (!latestEvent || !config.device) {
    rafId = null;
    return;
  }

  // Use cached orientation value
  const isLandscape = cachedOrientation;

  // Get raw values
  const beta = latestEvent.beta;
  const gamma = latestEvent.gamma;

  if (beta === null || gamma === null)
    return console.warn('no device orientation data');

  // Map values based on orientation
  let x, y;
  if (isLandscape) {
    // In landscape, swap the axes
    x = mapOrientation(beta, deviceMapping.beta);
    y = mapOrientation(gamma, deviceMapping.gamma);
  } else {
    // In portrait, use normal mapping
    x = mapOrientation(gamma, deviceMapping.gamma);
    y = mapOrientation(beta, deviceMapping.beta);
  }

  // Clamp once after mapping
  x = gsap.utils.clamp(-1, 1, x);
  y = gsap.utils.clamp(-1, 1, y);

  // Initialize smoothed values if needed
  if (smoothedX === null) smoothedX = x;
  if (smoothedY === null) smoothedY = y;

  // Apply jump limiting
  if (lastX !== null && lastY !== null) {
    const deltaX = x - parseFloat(lastX);
    const deltaY = y - parseFloat(lastY);

    // Limit maximum jump per frame
    if (Math.abs(deltaX) > deviceMapping.maxJump) {
      x = parseFloat(lastX) + Math.sign(deltaX) * deviceMapping.maxJump;
    }
    if (Math.abs(deltaY) > deviceMapping.maxJump) {
      y = parseFloat(lastY) + Math.sign(deltaY) * deviceMapping.maxJump;
    }
  }

  // Apply smoothing (exponential moving average)
  smoothedX =
    smoothedX * deviceMapping.smoothing + x * (1 - deviceMapping.smoothing);
  smoothedY =
    smoothedY * deviceMapping.smoothing + y * (1 - deviceMapping.smoothing);

  // Apply deadzone to smoothed values
  if (lastX !== null && lastY !== null) {
    const deltaX = Math.abs(smoothedX - parseFloat(lastX));
    const deltaY = Math.abs(smoothedY - parseFloat(lastY));

    // If change is within deadzone, use previous values
    if (deltaX < deviceMapping.deadzone) smoothedX = parseFloat(lastX);
    if (deltaY < deviceMapping.deadzone) smoothedY = parseFloat(lastY);
  }

  // Use smoothed values
  x = smoothedX;
  y = smoothedY;

  // Format values once
  const xStr = x.toFixed(2);
  const yStr = y.toFixed(2);

  // Only update if values have changed
  if (xStr !== lastX || yStr !== lastY) {
    lastX = xStr;
    lastY = yStr;

    // Update debug display
    debug.innerText = `x: ${xStr}; y: ${yStr} (β: ${beta.toFixed(0)}° γ: ${gamma.toFixed(0)}°)`;

    // Direct CSS update
    section.style.setProperty('--x', xStr);
    section.style.setProperty('--y', yStr);
  }

  // Clear RAF id
  rafId = null;
};

// Device orientation handling
const handleDeviceOrientation = event => {
  if (!config.device) return;

  // Store latest event
  latestEvent = event;

  // Schedule update if not already scheduled
  if (!rafId) {
    rafId = requestAnimationFrame(processDeviceOrientation);
  }
};

// Request device orientation permission (required for iOS 13+)
const requestDeviceOrientationPermission = async () => {
  if (typeof DeviceOrientationEvent.requestPermission === 'function') {
    try {
      const response = await DeviceOrientationEvent.requestPermission();
      return response === 'granted';
    } catch (error) {
      console.error('Error requesting device orientation permission:', error);
      return false;
    }
  } else {
    // Permission not required on this device/browser
    return true;
  }
};

// Setup device orientation
const setupDeviceOrientation = async () => {
  if (config.device) {
    const hasPermission = await requestDeviceOrientationPermission();
    if (hasPermission) {
      checkOrientation(); // Update orientation cache
      window.addEventListener('deviceorientation', handleDeviceOrientation);
    } else {
      console.warn('Device orientation permission denied');
      // Optionally, disable the device option if permission is denied
      config.device = false;
      ctrl.refresh();
    }
  } else {
    window.removeEventListener('deviceorientation', handleDeviceOrientation);
    // Clean up any pending RAF
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    latestEvent = null;
    lastX = null;
    lastY = null;
    smoothedX = null;
    smoothedY = null;
  }
};

// Initial setup
setupDeviceOrientation();

// Watch for device toggle changes
ctrl.on('change', event => {
  if (event.target.key === 'device') {
    setupDeviceOrientation();
  }
});
