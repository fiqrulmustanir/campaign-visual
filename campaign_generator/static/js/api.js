/** Same-origin interface to Flask's data services. */
export class CampaignApi {
  async post(path, payload) {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || 'Layanan tidak dapat dihubungi.');
    }
    return response;
  }

  async parseBrands(csv) {
    const response = await this.post('/api/brands/parse', { csv });
    return (await response.json()).brands;
  }

  async parseEmailCC(csv) {
    const response = await this.post('/api/email-cc/parse', { csv });
    return (await response.json()).cc;
  }

  async createEmailDraft(campaign, pdfLink, ccMap) {
    const response = await this.post('/api/email/draft', {
      campaign, pdf_link: pdfLink, cc_map: ccMap,
    });
    return response.json();
  }

  async downloadCampaign(campaign) {
    if (!campaign) {
      alert('Generate campaign first');
      return;
    }
    try {
      const response = await this.post('/api/campaigns/export', campaign);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1] || 'campaign.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      alert('Ekspor JSON gagal: ' + error.message);
    }
  }
}

export const campaignApi = new CampaignApi();
