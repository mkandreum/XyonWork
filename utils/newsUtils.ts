/** News categories as stored by the API, in the words shown to people. */
export const NEWS_CATEGORY_LABEL: Record<string, string> = {
    CORPORATE: 'Corporativa',
    EVENT: 'Evento',
    URGENT: 'Urgente',
};

export const newsCategoryLabel = (category: string) => NEWS_CATEGORY_LABEL[category] || category;
