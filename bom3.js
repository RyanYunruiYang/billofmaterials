// bom-mem-table.js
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

function toMarkdownTable({ cpu, memModules, gpus, disks, nets, motherboard, bios }) {
  const lines = [
    '| Component       | Details                                                       | Qty |',
    '| --------------- | ------------------------------------------------------------- | --- |',
    `| CPU             | ${cpu.manufacturer} ${cpu.brand} (${cpu.physicalCores}c/${cpu.cores}t @ ${cpu.speed} GHz) | 1   |`
  ];

  // **NEW**: group modules by size
  const countBySize = memModules.reduce((acc, m) => {
    const sizeGB = (m.size / (1024 ** 3)).toFixed(1) + ' GB';
    acc[sizeGB] = (acc[sizeGB] || 0) + 1;
    return acc;
  }, {});
  for (const [size, count] of Object.entries(countBySize)) {
    lines.push(`| RAM             | ${size} DIMMs                                                 | ${count}  |`);
  }

  gpus.forEach(g =>
    lines.push(
      `| GPU #${g.index}        | ${g.name} (UUID: ${g.uuid}, ${g.memory})                   | 1   |`
    )
  );

  disks.forEach(d =>
    lines.push(
      `| Disk            | ${d.vendor} ${d.name} ${d.size} (${d.type}, ${d.interface}) | 1   |`
    )
  );

  nets
    .filter(n => !n.virtual)
    .forEach(n =>
      lines.push(
        `| NIC (${n.iface})   | MAC ${n.mac}, ${n.speed} Mbps, ${n.type}${n.addressBus ? ` (PCI: ${n.addressBus})` : ''} | 1   |`
      )
    );

  lines.push(
    `| Motherboard     | ${motherboard.manufacturer} ${motherboard.model} v${motherboard.version} (SN ${motherboard.serial}) | 1   |`
  );
  lines.push(
    `| BIOS            | ${bios.vendor} v${bios.version} (released ${bios.releaseDate})               | 1   |`
  );

  return lines.join('\n');
}

async function main() {
  const [cpu, memModules, disks, nets, baseboard, bios] = await Promise.all([
    si.cpu(),
    si.memLayout(),       // get individual DIMMs
    si.diskLayout(),
    si.networkInterfaces(),
    si.baseboard(),
    si.bios(),
  ]);
  const gpus       = await getGPUInfo();

  const table = toMarkdownTable({
    cpu,
    memModules,
    gpus,
    disks: disks.map(d => ({
      vendor: d.vendor,
      name: d.name,
      size: (d.size / 1024 ** 3).toFixed(1) + ' GB',
      type: d.type,
      interface: d.interfaceType,
    })),
    nets: nets.map(n => ({
      iface: n.iface,
      mac: n.mac,
      speed: n.speed || '—',
      type: n.type,
      addressBus: n.addressBus || '',
      virtual: n.virtual,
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
  });

  console.log(table);
}

main().catch(err => {
  console.error('Failed to gather BOM:', err);
  process.exit(1);
});

