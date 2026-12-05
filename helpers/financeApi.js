import api from './api';

/**
 * Delete a finance transaction by ID or UUID.
 * Falls back to POST method-spoofing if a proxy/server rejects raw HTTP DELETE.
 */
export async function deleteFinanceTransaction(targetId) {
    if (!targetId) {
        throw new Error('ID transaksi tidak ditemukan.');
    }

    try {
        return await api.delete(`/admin/finances/${targetId}`);
    } catch (error) {
        const status = error?.response?.status;
        if (status === 405 || status === 501) {
            const formData = new FormData();
            formData.append('_method', 'DELETE');
            return await api.post(`/admin/finances/${targetId}`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                    'X-HTTP-Method-Override': 'DELETE',
                },
            });
        }
        throw error;
    }
}
