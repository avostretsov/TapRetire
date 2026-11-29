export type ProRataInput = {
  traditionalIraPretaxBalance: number;
};

export type ProRataAlert = {
  isTriggered: boolean;
  isHighUrgency: boolean;
  title: string;
  message: string;
  actions: string[];
  disclaimer: string;
};

export function evaluateProRataAlert(input: ProRataInput, asOfDate: Date): ProRataAlert {
  const isTriggered = input.traditionalIraPretaxBalance > 0;
  const isHighUrgency = asOfDate.getMonth() >= 9;

  if (!isTriggered) {
    return {
      isTriggered: false,
      isHighUrgency: false,
      title: 'No pro-rata risk detected',
      message: 'No pre-tax Traditional IRA balance detected for this check.',
      actions: [],
      disclaimer:
        'Educational information only. TapRetire does not provide tax, legal, or investment advice.',
    };
  }

  const urgencyText = isHighUrgency
    ? 'Year-end is close. If applicable, users often review options before Dec 31.'
    : 'If applicable, users often review this before year-end.';

  return {
    isTriggered: true,
    isHighUrgency,
    title: 'Potential pro-rata rule risk',
    message:
      `You currently have pre-tax Traditional IRA balance ($${input.traditionalIraPretaxBalance.toLocaleString()}). ` +
      'If you complete IRA distributions or conversions during the year and still hold pre-tax Traditional/SEP/SIMPLE IRA balance on Dec 31, pro-rata tax treatment may apply. ' +
      urgencyText,
    actions: [
      'Confirm your expected year-end (Dec 31) pre-tax Traditional/SEP/SIMPLE IRA balance.',
      'Review whether rolling eligible pre-tax IRA funds into a current employer plan is available.',
      'Review whether conversion timing this year changes your tax outcome.',
      'Mark this alert as handled for the current tax year after confirming your plan.',
    ],
    disclaimer:
      'Educational information only. TapRetire does not provide tax, legal, or investment advice. Consult a qualified tax professional.',
  };
}
