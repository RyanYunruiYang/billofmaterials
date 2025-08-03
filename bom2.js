// bom-table.js
const si = require('systeminformation');
const { execSync } = require('child_process');

async function getGPUInfo() {
  try {
    const raw = execSync(
      'nvidia-smi --query-gpu=index,name,uuid,memory.total --format=csv,noheader',
      { encoding: 'utf8' }
    );
    return raw
      .trim()
      .split('\n')
      .map(line => {
        const [index, name, uuid, mem] = line.split(',').map(s => s.trim());
        return { index: +index, name, uuid, memory: mem };
      });
  } catch {
    return [];
  }
}

function toMarkdownTable(bom) {
  const lines = [];
  lines.push('| Component       | Details                                                       | Qty |');
  lines.push('| --------------- | ------------------------------------------------------------- | --- |');
  lines.push(`| CPU             | ${bom.cpu.manufacturer} ${bom.cpu.brand} (${bom.cpu.cores}c/${bom.cpu.threads}t @ ${bom.cpu.speed}) | 1   |`);
  lines.push(`| RAM             | ${bom.ram.total}                                              | 1   |`);

  bom.gpus.forEach(g =>
    lines.push(
      `| GPU #${g.index}        | ${g.name} (UUID: ${g.uuid}, ${g.memory})                   | 1   |`
    )
  );

  bom.disks.forEach(d =>
    lines.push(
      `| Disk            | ${d.vendor} ${d.name} ${d.size} (${d.type}, ${d.interface}) | 1   |`
    )
  );

  bom.networkInterfaces.forEach(n =>
    lines.push(
      `| NIC (${n.iface})   | MAC ${n.mac}, ${n.speed} Mbps, ${n.type}${n.pciBus ? ` (PCI: ${n.pciBus})` : ''} | 1   |`
    )
  );

  lines.push(
    `| Motherboard     | ${bom.motherboard.manufacturer} ${bom.motherboard.model} v${bom.motherboard.version} (SN ${bom.motherboard.serial}) | 1   |`
  );
  lines.push(
    `| BIOS            | ${bom.bios.vendor} v${bom.bios.version} (released ${bom.bios.releaseDate}) | 1   |`
  );

  return lines.join('\n');
}

async function main() {
  const [
    cpu,
    mem,
    disks,
    nets,
    baseboard,
    bios,
  ] = await Promise.all([
    si.cpu(),
    si.mem(),
    si.diskLayout(),
    si.networkInterfaces(),
    si.baseboard(),
    si.bios(),
  ]);

  const gpus = await getGPUInfo();

  const bom = {
    cpu: {
      manufacturer: cpu.manufacturer,
      brand: cpu.brand,
      cores: cpu.physicalCores,
      threads: cpu.cores,
      speed: cpu.speed + ' GHz',
    },
    ram: {
      total: (mem.total / 1024 ** 3).toFixed(1) + ' GB',
    },
    gpus,
    disks: disks.map(d => ({
      vendor: d.vendor,
      name: d.name,
      size: (d.size / 1024 ** 3).toFixed(1) + ' GB',
      type: d.type,
      interface: d.interfaceType,
    })),
    networkInterfaces: nets
      .filter(n => !n.virtual)
      .map(n => ({
        iface: n.iface,
        mac: n.mac,
        speed: n.speed,
        type: n.type,
        pciBus: n.addressBus || '',
      })),
    motherboard: {
      manufacturer: baseboard.manufacturer,
      model: baseboard.model,
      version: baseboard.version,
      serial: baseboard.serial,
    },
    bios: {
      vendor: bios.vendor,
      version: bios.version,
      releaseDate: bios.releaseDate,
    },
  };

  console.log(toMarkdownTable(bom));
}

main().catch(err => {
  console.error('Failed to gather BOM:', err);
  process.exit(1);
});

