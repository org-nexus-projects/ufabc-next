type CsvLead = {
  name: string;
  whatsapp: string;
  createdAt: Date;
  confirmationStatus: string;
};

export class CampaignLeadsMapper {
  toSignupResponse() {
    return { ok: true } as const;
  }

  toCsv(leads: CsvLead[]) {
    const rows = leads.map(
      ({ name, whatsapp, createdAt, confirmationStatus }) => {
        const csvName = /^\s*[=+\-@＝＋－＠]/u.test(name) ? `'${name}` : name;
        return `"${csvName.replaceAll('"', '""')}",${whatsapp},${createdAt.toISOString()},${confirmationStatus}`;
      }
    );
    return [
      '\uFEFFNome,WhatsApp,Inscrição (UTC),Status WhatsApp',
      ...rows,
      '',
    ].join('\r\n');
  }
}
