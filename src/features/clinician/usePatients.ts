import { useQuery } from '@tanstack/react-query';
import { useServices } from '../../app/providers/ServiceProvider';

export function usePatients() {
    const services = useServices();
    const { data } = useQuery({
        queryKey: ["patients", services.mode],
        queryFn: () => services.sessions.listPatients(),
        staleTime: 5 * 60000
    });

    return data ?? [];
}