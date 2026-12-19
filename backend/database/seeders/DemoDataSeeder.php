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

class DemoDataSeeder extends Seeder
{
    public const DEMO_PASSWORD = 'Password123!';

    public const DEMO_TICKET_TOKENS = [
        'valid_1' => 'eventpass-demo-valid-ticket-001',
        'valid_2' => 'eventpass-demo-valid-ticket-002',
        'used' => 'eventpass-demo-used-ticket-003',
        'revoked' => 'eventpass-demo-revoked-ticket-004',
    ];

    public function run(): void
    {
        $passwordHash = Hash::make(self::DEMO_PASSWORD);

        $owner = User::updateOrCreate(
            ['email' => 'owner@eventpass.test'],
            ['name' => 'Salma Owner', 'password' => $passwordHash, 'email_verified_at' => now()]
        );
        $admin = User::updateOrCreate(
            ['email' => 'admin@eventpass.test'],
            ['name' => 'Karim Admin', 'password' => $passwordHash, 'email_verified_at' => now()]
        );
        $manager = User::updateOrCreate(
            ['email' => 'manager@eventpass.test'],
            ['name' => 'Nadia Manager', 'password' => $passwordHash, 'email_verified_at' => now()]
        );
        $staff = User::updateOrCreate(
            ['email' => 'staff@eventpass.test'],
            ['name' => 'Amine Check-in', 'password' => $passwordHash, 'email_verified_at' => now()]
        );
        $memberParticipant = User::updateOrCreate(
            ['email' => 'participant@eventpass.test'],
            ['name' => 'Lina Membre', 'password' => $passwordHash, 'email_verified_at' => now()]
        );

        $org1 = Organization::updateOrCreate(
            ['slug' => 'atlas-tech-events'],
            [
                'name' => 'Atlas Tech Events',
                'status' => 'active',
                'branding_settings' => ['primary_color' => '#4F46E5', 'tagline' => 'Conférences & Innovation'],
            ]
        );

        $org2 = Organization::updateOrCreate(
            ['slug' => 'morocco-dev-summit'],
            [
                'name' => 'Morocco Dev Summit',
                'status' => 'active',
                'branding_settings' => ['primary_color' => '#FF6B3D', 'tagline' => 'Communauté Tech'],
            ]
        );

        $memberships = [
            [$org1->id, $owner->id, 'owner', 'active'],
            [$org1->id, $admin->id, 'admin', 'active'],
            [$org1->id, $manager->id, 'event_manager', 'active'],
            [$org1->id, $staff->id, 'checkin_staff', 'active'],
            [$org1->id, $memberParticipant->id, 'participant', 'active'],
            [$org2->id, $owner->id, 'admin', 'active'],
            [$org2->id, $manager->id, 'owner', 'active'],
        ];

        foreach ($memberships as [$orgId, $userId, $role, $status]) {
            Membership::updateOrCreate(
                ['organization_id' => $orgId, 'user_id' => $userId],
                ['role' => $role, 'status' => $status]
            );
        }

        $summit = Event::withoutGlobalScope('organization')->updateOrCreate(
            ['slug' => 'ai-cloud-summit-2026'],
            [
                'organization_id' => $org1->id,
                'title' => 'AI & Cloud Summit 2026',
                'description' => 'Conférence annuelle dédiée aux architectures Cloud, API sécurisées et systèmes distribués.',
                'start_at' => now()->addDays(10)->setTime(9, 0),
                'end_at' => now()->addDays(10)->setTime(18, 0),
                'capacity' => 150,
                'status' => 'published',
                'visibility' => true,
            ]
        );

        $workshop = Event::withoutGlobalScope('organization')->updateOrCreate(
            ['slug' => 'workshop-react-laravel-2026'],
            [
                'organization_id' => $org1->id,
                'title' => 'Workshop React & Laravel',
                'description' => 'Atelier pratique full-stack pour maîtriser les contrats OpenAPI et Sanctum.',
                'start_at' => now()->addDays(20)->setTime(14, 0),
                'end_at' => now()->addDays(20)->setTime(17, 30),
                'capacity' => 40,
                'status' => 'published',
                'visibility' => true,
            ]
        );

        $draftEvent = Event::withoutGlobalScope('organization')->updateOrCreate(
            ['slug' => 'internal-planning-2026'],
            [
                'organization_id' => $org1->id,
                'title' => 'Planification Interne 2026',
                'description' => 'Événement brouillon non visible publiquement.',
                'start_at' => now()->addDays(35)->setTime(10, 0),
                'end_at' => now()->addDays(35)->setTime(16, 0),
                'capacity' => 25,
                'status' => 'draft',
                'visibility' => false,
            ]
        );

        Event::withoutGlobalScope('organization')->updateOrCreate(
            ['slug' => 'edition-passee-2025'],
            [
                'organization_id' => $org1->id,
                'title' => 'Édition Passée 2025',
                'description' => 'Événement archivé de démonstration.',
                'start_at' => now()->subDays(30)->setTime(9, 0),
                'end_at' => now()->subDays(30)->setTime(18, 0),
                'capacity' => 100,
                'status' => 'archived',
                'visibility' => true,
            ]
        );

        Event::withoutGlobalScope('organization')->updateOrCreate(
            ['slug' => 'dev-summit-rabat-2026'],
            [
                'organization_id' => $org2->id,
                'title' => 'Dev Summit Rabat 2026',
                'description' => 'Événement d’une seconde organisation pour tester le multi-tenancy.',
                'start_at' => now()->addDays(15)->setTime(9, 30),
                'end_at' => now()->addDays(15)->setTime(17, 0),
                'capacity' => 200,
                'status' => 'published',
                'visibility' => true,
            ]
        );

        RegistrationForm::withoutGlobalScope('organization')->updateOrCreate(
            ['event_id' => $summit->id],
            [
                'organization_id' => $org1->id,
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

        RegistrationForm::withoutGlobalScope('organization')->updateOrCreate(
            ['event_id' => $draftEvent->id],
            [
                'organization_id' => $org1->id,
                'version' => '1.0',
                'schema_json' => [
                    'fields' => [
                        ['name' => 'department', 'label' => 'Département', 'type' => 'text', 'required' => true, 'min' => 2, 'max' => 60],
                    ],
                ],
            ]
        );

        $gateMain = Gate::withoutGlobalScope('organization')->updateOrCreate(
            ['organization_id' => $org1->id, 'event_id' => $summit->id, 'name' => 'Entrée Principale'],
            ['access_policy' => ['allow_all' => true]]
        );

        $gateVip = Gate::withoutGlobalScope('organization')->updateOrCreate(
            ['organization_id' => $org1->id, 'event_id' => $summit->id, 'name' => 'Accès VIP & Speakers'],
            ['access_policy' => ['vip_only' => true]]
        );

        EventCheckerAssignment::withoutGlobalScope('organization')->firstOrCreate([
            'organization_id' => $org1->id,
            'event_id' => $summit->id,
            'user_id' => $staff->id,
        ]);

        $scannerMain = ScannerDevice::withoutGlobalScope('organization')->updateOrCreate(
            ['organization_id' => $org1->id, 'device_label' => 'Terminal Accueil #01'],
            ['gate_id' => $gateMain->id, 'status' => 'active', 'last_seen_at' => now()->subMinutes(15)]
        );

        ScannerDevice::withoutGlobalScope('organization')->updateOrCreate(
            ['organization_id' => $org1->id, 'device_label' => 'Terminal Secours (Désactivé)'],
            ['gate_id' => $gateVip->id, 'status' => 'disabled']
        );

        $sampleParticipants = [
            [
                'name' => 'Sara Benali',
                'email' => 'sara.benali@example.com',
                'phone' => '+212600112233',
                'external_reference' => 'AT-101',
                'answers' => ['company' => 'Atlas Cloud', 'work_email' => 'sara@atlascloud.ma', 't_shirt_size' => 'M', 'accept_terms' => true],
                'ticket_status' => 'valid',
                'raw_token' => self::DEMO_TICKET_TOKENS['valid_1'],
            ],
            [
                'name' => 'Youssef El Amrani',
                'email' => 'youssef.amrani@example.com',
                'phone' => '+212600445566',
                'external_reference' => 'AT-102',
                'answers' => ['company' => 'Rabat Labs', 'work_email' => 'youssef@rabatlabs.ma', 't_shirt_size' => 'L', 'accept_terms' => true],
                'ticket_status' => 'valid',
                'raw_token' => self::DEMO_TICKET_TOKENS['valid_2'],
            ],
            [
                'name' => 'Khadija Mansouri',
                'email' => 'khadija.mansouri@example.com',
                'phone' => '+212600778899',
                'external_reference' => 'AT-103',
                'answers' => ['company' => 'Casa Data', 'work_email' => 'khadija@casadata.ma', 't_shirt_size' => 'S', 'accept_terms' => true],
                'ticket_status' => 'used',
                'raw_token' => self::DEMO_TICKET_TOKENS['used'],
            ],
            [
                'name' => 'Omar Tazi',
                'email' => 'omar.tazi@example.com',
                'phone' => '+212600990011',
                'external_reference' => 'AT-104',
                'answers' => ['company' => 'Fès Digital', 'work_email' => 'omar@fesdigital.ma', 't_shirt_size' => 'XL', 'accept_terms' => true],
                'ticket_status' => 'revoked',
                'raw_token' => self::DEMO_TICKET_TOKENS['revoked'],
            ],
        ];

        foreach ($sampleParticipants as $item) {
            $participant = Participant::withoutGlobalScope('organization')->updateOrCreate(
                ['organization_id' => $org1->id, 'email' => $item['email']],
                [
                    'name' => $item['name'],
                    'phone' => $item['phone'],
                    'external_reference' => $item['external_reference'],
                ]
            );

            $registration = Registration::withoutGlobalScope('organization')->updateOrCreate(
                ['organization_id' => $org1->id, 'event_id' => $summit->id, 'participant_id' => $participant->id],
                ['status' => $item['ticket_status'] === 'revoked' ? 'cancelled' : 'confirmed']
            );

            FormSubmission::withoutGlobalScope('organization')->updateOrCreate(
                ['organization_id' => $org1->id, 'event_id' => $summit->id, 'participant_id' => $participant->id],
                ['answers_json' => $item['answers'], 'status' => 'approved']
            );

            $ticket = Ticket::withoutGlobalScope('organization')->updateOrCreate(
                ['token_hash' => Ticket::hashToken($item['raw_token'])],
                [
                    'organization_id' => $org1->id,
                    'registration_id' => $registration->id,
                    'token_encrypted' => $item['raw_token'],
                    'status' => $item['ticket_status'],
                    'issued_at' => now()->subDays(2),
                    'revoked_at' => $item['ticket_status'] === 'revoked' ? now()->subDay() : null,
                ]
            );

            NotificationLog::withoutGlobalScope('organization')->firstOrCreate(
                ['organization_id' => $org1->id, 'recipient_id' => $participant->id, 'type' => 'email'],
                ['status' => 'sent', 'sent_at' => now()->subDays(2)]
            );

            if ($item['ticket_status'] === 'used') {
                CheckIn::withoutGlobalScope('organization')->firstOrCreate(
                    ['organization_id' => $org1->id, 'event_id' => $summit->id, 'ticket_id' => $ticket->id, 'result' => true],
                    [
                        'gate_id' => $gateMain->id,
                        'device_id' => $scannerMain->id,
                        'agent_id' => $staff->id,
                        'scanned_at' => now()->subMinutes(20),
                    ]
                );
            }
        }

        // Additional registration on Workshop for chart variety
        $workshopParticipant = Participant::withoutGlobalScope('organization')->firstWhere([
            'organization_id' => $org1->id,
            'email' => 'sara.benali@example.com',
        ]);
        if ($workshopParticipant) {
            $wReg = Registration::withoutGlobalScope('organization')->updateOrCreate(
                ['organization_id' => $org1->id, 'event_id' => $workshop->id, 'participant_id' => $workshopParticipant->id],
                ['status' => 'confirmed']
            );
            Ticket::withoutGlobalScope('organization')->updateOrCreate(
                ['token_hash' => Ticket::hashToken('eventpass-demo-workshop-ticket-005')],
                [
                    'organization_id' => $org1->id,
                    'registration_id' => $wReg->id,
                    'token_encrypted' => 'eventpass-demo-workshop-ticket-005',
                    'status' => 'valid',
                    'issued_at' => now()->subDay(),
                ]
            );
        }

        // Demo participant's own registration & QR ticket for /me/registrations and /me/tickets
        $demoMemberParticipant = Participant::withoutGlobalScope('organization')->updateOrCreate(
            ['organization_id' => $org1->id, 'email' => $memberParticipant->email],
            [
                'user_id' => $memberParticipant->id,
                'name' => $memberParticipant->name,
                'phone' => '+212600000005',
                'external_reference' => 'MEM-001',
            ]
        );
        $memberReg = Registration::withoutGlobalScope('organization')->updateOrCreate(
            ['organization_id' => $org1->id, 'event_id' => $workshop->id, 'participant_id' => $demoMemberParticipant->id],
            ['status' => 'confirmed']
        );
        Ticket::withoutGlobalScope('organization')->updateOrCreate(
            ['token_hash' => Ticket::hashToken('eventpass-demo-participant-ticket-006')],
            [
                'organization_id' => $org1->id,
                'registration_id' => $memberReg->id,
                'token_encrypted' => 'eventpass-demo-participant-ticket-006',
                'status' => 'valid',
                'issued_at' => now()->subHours(6),
            ]
        );

        if (AuditLog::withoutGlobalScope('organization')->where('organization_id', $org1->id)->count() === 0) {
            AuditLog::withoutGlobalScope('organization')->create([
                'organization_id' => $org1->id,
                'actor_id' => $owner->id,
                'action' => 'event.created',
                'target_type' => 'event',
                'target_id' => $summit->id,
                'metadata' => ['title' => $summit->title, 'status' => 'published'],
            ]);
            AuditLog::withoutGlobalScope('organization')->create([
                'organization_id' => $org1->id,
                'actor_id' => $manager->id,
                'action' => 'registration_form.updated',
                'target_type' => 'registration_form',
                'target_id' => $summit->id,
                'metadata' => ['event_id' => $summit->id, 'fields_count' => 4],
            ]);
            AuditLog::withoutGlobalScope('organization')->create([
                'organization_id' => $org1->id,
                'actor_id' => $staff->id,
                'action' => 'check_in.granted',
                'target_type' => 'check_in',
                'target_id' => $summit->id,
                'metadata' => ['event_id' => $summit->id, 'gate_id' => $gateMain->id],
            ]);
        }
    }
}
