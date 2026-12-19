import { Link } from 'react-router-dom';
import { SearchX } from 'lucide-react';
import { EmptyState } from '../../components/ui/States';
import Button from '../../components/ui/Button';

export default function NotFound() {
  return (
    <div className="mx-auto mt-16 max-w-md card">
      <EmptyState icon={SearchX} title="Page introuvable" description="L’adresse saisie n’existe pas ou a été déplacée." action={<Link to="/"><Button>Retour au tableau de bord</Button></Link>} />
    </div>
  );
}
