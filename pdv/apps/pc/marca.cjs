// Troca o nome e o ícone do executável. Uso: node marca.cjs programa.exe icone.ico 1.0.0
const fs = require('fs');
(async () => {
  const [, , exe, ico, versao] = process.argv, R = await import(require.resolve('resedit'));
  const pe = R.NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true }), res = R.NtExecutableResource.from(pe);
  const grupo = R.Resource.IconGroupEntry.fromEntries(res.entries)[0];
  R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, grupo.id, grupo.lang, R.Data.IconFile.from(fs.readFileSync(ico)).icons.map(i => i.data));
  const v = R.Resource.VersionInfo.fromEntries(res.entries)[0], [a, b, c] = versao.split('.').map(Number);
  v.setFileVersion(a, b, c, 0); v.setProductVersion(a, b, c, 0);
  for (const l of v.getAllLanguagesForStringValues()) v.setStringValues(l, { ProductName: 'Sistema-Disk', FileDescription: 'Sistema-Disk', CompanyName: 'Sistema-Disk', InternalName: 'Sistema-Disk', OriginalFilename: 'Sistema-Disk.exe', FileVersion: versao, ProductVersion: versao });
  v.outputToResourceEntries(res.entries); res.outputResource(pe); fs.writeFileSync(exe, Buffer.from(pe.generate()));
})();
