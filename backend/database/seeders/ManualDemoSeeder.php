<?php

namespace Database\Seeders;

use App\Models\AuditLog;
use App\Models\CheckIn;
use App\Models\Event;
use App\Models\EventCheckerAssignment;
use App\Models\FormSubmission;
use App\Models\Gate;
use App\Models\Membership;
use App\Models\NotificationLog;
use App\Models\Organization;
use App\Models\Participant;
use App\Models\Registration;
use App\Models\RegistrationForm;
use App\Models\ScannerDevice;
use App\Models\Ticket;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class ManualDemoSeeder extends Seeder
{
    public const DEMO_PASSWORD = 'Password123!';

    public const DEMO_TOKENS = [
        'participant_summit_valid' => 'demo-ticket-participant-summit-001',
        'sara_summit_valid' => 'demo-ticket-sara-summit-002',
        'khadija_summit_used' => 'demo-ticket-khadija-used-003',
        'omar_summit_revoked' => 'demo-ticket-omar-revoked-004',
        'youssef_workshop_valid' => 'demo-ticket-youssef-workshop-005',
    ];

    public function run(): void
    {
        $passwordHash = Hash::make(self::DEMO_PASSWORD);

        // 1. Dedicated demo accounts (non-destructive: firstOrCreate preserves any existing user record)
        $participantUser = User::firstOrCreate(
            ['email' => 'participant@eventpass.test'],
            [
                'name' => 'Lina Participant',
                'password' => $passwordHash,
                'email_verified_at' => now(),
            ]
        );

        $organizerUser = User::firstOrCreate(
            ['email' => 'demo.organizer@eventpass.test'],
            [
                'name' => 'Salma Organizer',
                'password' => $passwordHash,
                'email_verified_at' => now(),
            ]
        );

        $checkerUser = User::firstOrCreate(
            ['email' => 'checker@eventpass.test'],
            [
                'name' => 'Amine Checker',
                'password' => $passwordHash,
                'email_verified_at' => now(),
            ]
        );

        // 2. Demo organization owned by Organizer + Checker membership
        $org = Organization::firstOrCreate(
            ['slug' => 'atlas-demo-events'],
            [
                'name' => 'Atlas Demo Events',
                'status' => 'active',
                'branding_settings' => [
                    'primary_color' => '#4F46E5',
                    'tagline' => 'Plateforme événementielle de démonstration',
                ],
            ]
        );

        Membership::firstOrCreate(
            ['organization_id' => $org->id, 'user_id' => $organizerUser->id],
            ['role' => 'owner', 'status' => 'active']
        );

        Membership::firstOrCreate(
            ['organization_id' => $org->id, 'user_id' => $checkerUser->id],
            ['role' => 'checkin_staff', 'status' => 'active']
        );

        // 3. Events across published, draft, and archived statuses
        $summit = Event::withoutGlobalScope('organization')->firstOrCreate(
            ['slug' => 'demo-ai-cloud-summit-2026'],
            [
                'organization_id' => $org->id,
                'title' => 'AI & Cloud Summit 2026',
                'description' => 'Conférence technologique annuelle dédiée aux architectures Cloud, à la sécurité API et aux systèmes distribués.',
                'start_at' => now()->addDays(12)->setTime(9, 0),
                'end_at' => now()->addDays(12)->setTime(18, 0),
                'capacity' => 150,
                'status' => 'published',
                'visibility' => true,
            ]
        );

        $workshop = Event::withoutGlobalScope('organization')->firstOrCreate(
            ['slug' => 'demo-workshop-react-laravel-2026'],
            [
                'organization_id' => $org->id,
                'title' => 'Atelier React & Laravel 2026',
                'description' => 'Atelier pratique full-stack pour découvrir l’inscription en ligne et les billets QR.',
                'start_at' => now()->addDays(22)->setTime(14, 0),
                'end_at' => now()->addDays(22)->setTime(17, 30),
                'capacity' => 40,
                'status' => 'published',
                'visibility' => true,
            ]
        );

        $draftEvent = Event::withoutGlobalScope('organization')->firstOrCreate(
            ['slug' => 'demo-draft-planning-2026'],
            [
                'organization_id' => $org->id,
                'title' => 'Planification Interne Q4 2026',
                'description' => 'Événement en brouillon visible uniquement par l’organisateur.',
                'start_at' => now()->addDays(40)->setTime(10, 0),
                'end_at' => now()->addDays(40)->setTime(16, 0),
                'capacity' => 25,
                'status' => 'draft',
                'visibility' => false,
            ]
        );

        Event::withoutGlobalScope('organization')->firstOrCreate(
            ['slug' => 'demo-archived-edition-2025'],
            [
                'organization_id' => $org->id,
                'title' => 'Édition Passée 2025',
                'description' => 'Événement archivé pour la consultation historique.',
                'start_at' => now()->subDays(30)->setTime(9, 0),
                'end_at' => now()->subDays(30)->setTime(18, 0),
                'capacity' => 100,
                'status' => 'archived',
                'visibility' => true,
            ]
        );

        // 4. Dynamic registration forms
        RegistrationForm::withoutGlobalScope('organization')->firstOrCreate(
            ['event_id' => $summit->id],
            [
                'organization_id' => $org->id,
                'version' => '1.0',
                'schema_json' => [
                    'fields' => [
                        ['name' => 'company', 'label' => 'Entreprise / École', 'type' => 'text', 'required' => true, 'min' => 2, 'max' => 80],
                        ['name' => 'work_email', 'label' => 'E-mail professionnel', 'type' => 'email', 'required' => false],
                        ['name' => 't_shirt_size', 'label' => 'Taille T-shirt', 'type' => 'select', 'required' => true, 'options' => ['S', 'M', 'L', 'XL']],
                        ['name' => 'accept_terms', 'label' => 'J’accepte le règlement intérieur', 'type' => 'boolean', 'required' => true],
                    ],
                ],
            ]
        );

        RegistrationForm::withoutGlobalScope('organization')->firstOrCreate(
            ['event_id' => $workshop->id],
            [
                'organization_id' => $org->id,
                'version' => '1.0',
                'schema_json' => [
                    'fields' => [
                        ['name' => 'experience_level', 'label' => 'Niveau technique', 'type' => 'select', 'required' => true, 'options' => ['Débutant', 'Intermédiaire', 'Avancé']],
                        ['name' => 'bring_laptop', 'label' => 'Je viens avec mon ordinateur', 'type' => 'boolean', 'required' => false],
                    ],
                ],
            ]
        );

        // 5. Gates, Scanner Devices & Explicit Checker Assignment (assigned ONLY to $summit, NOT $workshop)
        $gateMain = Gate::withoutGlobalScope('organization')->firstOrCreate(
            ['organization_id' => $org->id, 'event_id' => $summit->id, 'name' => 'Entrée Principale'],
            ['access_policy' => ['allow_all' => true]]
        );

        $gateVip = Gate::withoutGlobalScope('organization')->firstOrCreate(
            ['organization_id' => $org->id, 'event_id' => $summit->id, 'name' => 'Accès VIP & Speakers'],
            ['access_policy' => ['vip_only' => true]]
        );

        $scannerMain = ScannerDevice::withoutGlobalScope('organization')->firstOrCreate(
            ['organization_id' => $org->id, 'device_label' => 'Terminal Accueil #01'],
            ['gate_id' => $gateMain->id, 'status' => 'active', 'last_seen_at' => now()->subMinutes(10)]
        );

        ScannerDevice::withoutGlobalScope('organization')->firstOrCreate(
            ['organization_id' => $org->id, 'device_label' => 'Terminal VIP #02'],
            ['gate_id' => $gateVip->id, 'status' => 'disabled']
        );

        EventCheckerAssignment::withoutGlobalScope('organization')->firstOrCreate([
            'organization_id' => $org->id,
            'event_id' => $summit->id,
            'user_id' => $checkerUser->id,
        ]);

        // 6. Realistic Registrations, QR Tickets & Check-ins
        $summitEntries = [
            [
                'user_id' => $participantUser->id,
                'name' => $participantUser->name,
                'email' => $participantUser->email,
                'phone' => '+212600000001',
                'external_reference' => 'DEMO-PART-001',
                'answers' => ['company' => 'Campus Rabat', 'work_email' => 'lina@campus.test', 't_shirt_size' => 'M', 'accept_terms' => true],
                'ticket_status' => 'valid',
                'raw_token' => self::DEMO_TOKENS['participant_summit_valid'],
            ],
            [
                'user_id' => null,
                'name' => 'Sara Benali',
                'email' => 'sara.benali@demo.test',
                'phone' => '+212600112233',
                'external_reference' => 'DEMO-101',
                'answers' => ['company' => 'Atlas Cloud', 'work_email' => 'sara@atlascloud.test', 't_shirt_size' => 'M', 'accept_terms' => true],
                'ticket_status' => 'valid',
                'raw_token' => self::DEMO_TOKENS['sara_summit_valid'],
            ],
            [
                'user_id' => null,
                'name' => 'Khadija Mansouri',
                'email' => 'khadija.mansouri@demo.test',
                'phone' => '+212600778899',
                'external_reference' => 'DEMO-102',
                'answers' => ['company' => 'Casa Data', 'work_email' => 'khadija@casadata.test', 't_shirt_size' => 'S', 'accept_terms' => true],
                'ticket_status' => 'used',
                'raw_token' => self::DEMO_TOKENS['khadija_summit_used'],
            ],
            [
                'user_id' => null,
                'name' => 'Omar Tazi',
                'email' => 'omar.tazi@demo.test',
                'phone' => '+212600990011',
                'external_reference' => 'DEMO-103',
                'answers' => ['company' => 'Fès Digital', 'work_email' => 'omar@fesdigital.test', 't_shirt_size' => 'XL', 'accept_terms' => true],
                'ticket_status' => 'revoked',
                'raw_token' => self::DEMO_TOKENS['omar_summit_revoked'],
            ],
        ];

        foreach ($summitEntries as $entry) {
            $participant = Participant::withoutGlobalScope('organization')->firstOrCreate(
                ['organization_id' => $org->id, 'email' => $entry['email']],
                [
                    'user_id' => $entry['user_id'],
                    'name' => $entry['name'],
                    'phone' => $entry['phone'],
                    'external_reference' => $entry['external_reference'],
                ]
            );

            $registration = Registration::withoutGlobalScope('organization')->firstOrCreate(
                ['organization_id' => $org->id, 'event_id' => $summit->id, 'participant_id' => $participant->id],
                ['status' => $entry['ticket_status'] === 'revoked' ? 'cancelled' : 'confirmed']
            );

            FormSubmission::withoutGlobalScope('organization')->firstOrCreate(
                ['organization_id' => $org->id, 'event_id' => $summit->id, 'participant_id' => $participant->id],
                ['answers_json' => $entry['answers'], 'status' => 'approved']
            );

            $ticket = Ticket::withoutGlobalScope('organization')->firstOrCreate(
                ['token_hash' => Ticket::hashToken($entry['raw_token'])],
                [
                    'organization_id' => $org->id,
                    'registration_id' => $registration->id,
                    'token_encrypted' => $entry['raw_token'],
                    'status' => $entry['ticket_status'],
                    'issued_at' => now()->subDays(2),
                    'revoked_at' => $entry['ticket_status'] === 'revoked' ? now()->subDay() : null,
                ]
            );

            NotificationLog::withoutGlobalScope('organization')->firstOrCreate(
                ['organization_id' => $org->id, 'recipient_id' => $participant->id, 'type' => 'email'],
                ['status' => 'sent', 'sent_at' => now()->subDays(2)]
            );

            if ($entry['ticket_status'] === 'used') {
                CheckIn::withoutGlobalScope('organization')->firstOrCreate(
                    ['organization_id' => $org->id, 'event_id' => $summit->id, 'ticket_id' => $ticket->id, 'result' => true],
                    [
                        'gate_id' => $gateMain->id,
                        'device_id' => $scannerMain->id,
                        'agent_id' => $checkerUser->id,
                        'scanned_at' => now()->subMinutes(25),
                    ]
                );
            }
        }

        // Unassigned Workshop attendee (proves checker cannot view/scan unassigned event)
        $youssef = Participant::withoutGlobalScope('organization')->firstOrCreate(
            ['organization_id' => $org->id, 'email' => 'youssef.elamrani@demo.test'],
            [
                'user_id' => null,
                'name' => 'Youssef El Amrani',
                'phone' => '+212600445566',
                'external_reference' => 'DEMO-201',
            ]
        );

        $workshopReg = Registration::withoutGlobalScope('organization')->firstOrCreate(
            ['organization_id' => $org->id, 'event_id' => $workshop->id, 'participant_id' => $youssef->id],
            ['status' => 'confirmed']
        );

        FormSubmission::withoutGlobalScope('organization')->firstOrCreate(
            ['organization_id' => $org->id, 'event_id' => $workshop->id, 'participant_id' => $youssef->id],
            ['answers_json' => ['experience_level' => 'Intermédiaire', 'bring_laptop' => true], 'status' => 'approved']
        );

        Ticket::withoutGlobalScope('organization')->firstOrCreate(
            ['token_hash' => Ticket::hashToken(self::DEMO_TOKENS['youssef_workshop_valid'])],
            [
                'organization_id' => $org->id,
                'registration_id' => $workshopReg->id,
                'token_encrypted' => self::DEMO_TOKENS['youssef_workshop_valid'],
                'status' => 'valid',
                'issued_at' => now()->subDay(),
            ]
        );

        // 7. Audit logs (seeded once per demo organization)
        if (AuditLog::withoutGlobalScope('organization')->where('organization_id', $org->id)->count() === 0) {
            AuditLog::withoutGlobalScope('organization')->create([
                'organization_id' => $org->id,
                'actor_id' => $organizerUser->id,
                'action' => 'event.created',
                'target_type' => 'event',
                'target_id' => $summit->id,
                'metadata' => ['title' => $summit->title, 'status' => 'published'],
            ]);
            AuditLog::withoutGlobalScope('organization')->create([
                'organization_id' => $org->id,
                'actor_id' => $organizerUser->id,
                'action' => 'event.checker_assigned',
                'target_type' => 'event',
                'target_id' => $summit->id,
                'metadata' => ['checker_email' => $checkerUser->email],
            ]);
            AuditLog::withoutGlobalScope('organization')->create([
                'organization_id' => $org->id,
                'actor_id' => $checkerUser->id,
                'action' => 'check_in.granted',
                'target_type' => 'check_in',
                'target_id' => $summit->id,
                'metadata' => ['event_id' => $summit->id, 'gate_id' => $gateMain->id],
            ]);
        }
    }
}
