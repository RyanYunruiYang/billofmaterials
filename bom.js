// bom.js
const si = require('systeminformation');
const { execSync } = require('child_process');

async function getGPUInfo() {
  try {
    // Query nvidia-smi for detailed A6000 info
    const raw = execSync('nvidia-smi --query-gpu=index,name,uuid,memory.total --format=csv,noheader', { encoding: 'utf8' });
    return raw
      .trim()
      .split('\n')
      .map(line => {
        const [index, name, uuid, mem] = line.split(',').map(s => s.trim());
        return { index: +index, name, uuid, memory: mem };
      });
  } catch (e) {
    return { error: 'nvidia-smi not available or no NVIDIA GPUs detected' };
  }
}

async function main() {
  const [
    cpu,
    mem,
    disks,
    nets,
    baseboard,
    bios,
    graphics,
  ] = await Promise.all([
    si.cpu(),
    si.mem(),
    si.diskLayout(),
    si.networkInterfaces(),
    si.baseboard(),
    si.bios(),
    si.graphics(),   // includes controllers array too
  ]);

  const gpus = await getGPUInfo();

  const bom = {
    cpu: {
      manufacturer: cpu.manufacturer,
      brand: cpu.brand,
      cores: cpu.physicalCores,
      threads: cpu.cores,
      speed: cpu.speed + 'GHz',
    },
    ram: {
      total: (mem.total / (1024 ** 3)).toFixed(1) + ' GB',
    },
    gpus,
    disks: disks.map(d => ({
      device: d.device,
      type: d.type,
      size: (d.size / (1024 ** 3)).toFixed(1) + ' GB',
      vendor: d.vendor,
      name: d.name,
      interface: d.interfaceType
    })),
    networkInterfaces: nets
      .filter(n => !n.virtual)
      .map(n => ({
        iface: n.iface,
        mac: n.mac,
        speed: n.speed + ' Mbps',
        type: n.type,
        pciBus: n.addressBus
      })),
    motherboard: {
      manufacturer: baseboard.manufacturer,
      model: baseboard.model,
      version: baseboard.version,
      serial: baseboard.serial
    },
    bios: {
      vendor: bios.vendor,
      version: bios.version,
      releaseDate: bios.releaseDate
    }
  };

  console.log(JSON.stringify(bom, null, 2));
}

main().catch(err => {
  console.error('Error gathering BOM:', err);
  process.exit(1);
});

